/**
 * In-memory stand-in for the slice of Prisma that PayrollService uses. It exists so payroll
 * business rules can be tested without a database. It models the two behaviours the P0 fixes rely on:
 *  - a transaction rolls every write back when the callback throws (undo journal), and
 *  - `SELECT ... FOR UPDATE` on a slip serialises concurrent transactions until commit/rollback.
 * It is NOT a substitute for a real PostgreSQL run: see docs/financial-audit/10-P0-VERIFICATION-RESULTS.md.
 */
type Row = Record<string, any>;

export class FakePayrollDb {
  slips = new Map<string, Row>();
  items = new Map<string, Row>();
  periods = new Map<string, Row>();
  users = new Map<string, Row>();
  profiles = new Map<string, Row>();
  auditLogs: Row[] = [];
  histories: Row[] = [];
  notifications: Row[] = [];
  failAuditInsert = false;
  /** Awaited between a transaction's read and write to force interleaving in concurrency tests. */
  yieldPoint: () => Promise<void> = () => new Promise((r) => setImmediate(r));
  private seq = 0;
  private locks = new Map<string, Promise<void>>();

  nextId(prefix: string) {
    return `${prefix}-${++this.seq}`;
  }

  // ------------------------------------------------------------------ matching helpers
  private matches(row: Row, where: Row = {}): boolean {
    return Object.entries(where).every(([key, cond]) => {
      if (key === 'periodId_userId') return row.periodId === (cond as Row).periodId && row.userId === (cond as Row).userId;
      if (key === 'organizationId_month_year') {
        const c = cond as Row;
        return row.organizationId === c.organizationId && row.month === c.month && row.year === c.year;
      }
      if (key === 'organizationId_userId') return row.organizationId === (cond as Row).organizationId && row.userId === (cond as Row).userId;
      if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
        const c = cond as Row;
        if ('equals' in c) {
          return c.mode === 'insensitive'
            ? String(row[key] ?? '').toLowerCase() === String(c.equals).toLowerCase()
            : row[key] === c.equals;
        }
        if ('in' in c) return (c.in as any[]).includes(row[key]);
        return true;
      }
      return row[key] === cond;
    });
  }

  private clone<T>(v: T): T {
    return v === undefined || v === null ? v : (JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? { __b: x.toString() } : x)), (_k, x) => (x && typeof x === 'object' && '__b' in x ? BigInt(x.__b) : x)) as T);
  }

  private withInclude(table: 'slip' | 'item' | 'period', row: Row | undefined, include?: Row): Row | null {
    if (!row) return null;
    const out: Row = { ...row };
    if (table === 'slip' && include) {
      if (include.items) {
        out.items = [...this.items.values()].filter((i) => i.slipId === row.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((i) => ({ ...i }));
      }
      if (include.period) out.period = { ...(this.periods.get(row.periodId) ?? {}) };
      if (include.user) out.user = { ...(this.users.get(row.userId) ?? {}) };
    }
    if (table === 'period' && include?.slips) {
      out.slips = [...this.slips.values()].filter((s) => s.periodId === row.id).map((s) => this.withInclude('slip', s, { items: true }));
    }
    return out;
  }

  // ------------------------------------------------------------------ client factory
  private client(journal: Array<() => void> | null, held: string[] | null) {
    const rec = (undo: () => void) => journal?.push(undo);
    const self = this;
    const table = (map: Map<string, Row>, kind: 'slip' | 'item' | 'period' | 'user' | 'profile') => ({
      findFirst: async (args: Row = {}) => {
        const row = [...map.values()].find((r) => self.matches(r, args.where));
        return kind === 'user' || kind === 'profile' ? (row ? { ...row } : null) : self.withInclude(kind as any, row, args.include);
      },
      findUnique: async (args: Row = {}) => {
        const row = [...map.values()].find((r) => self.matches(r, args.where));
        return kind === 'user' || kind === 'profile' ? (row ? { ...row } : null) : self.withInclude(kind as any, row, args.include);
      },
      findMany: async (args: Row = {}) => [...map.values()].filter((r) => self.matches(r, args.where)).map((r) => ({ ...r })),
      create: async (args: Row) => {
        const id = args.data.id ?? self.nextId(kind);
        const row = { id, createdAt: new Date(), updatedAt: new Date(), ...args.data };
        map.set(id, row);
        rec(() => map.delete(id));
        return kind === 'slip' ? self.withInclude('slip', row, args.include) : { ...row };
      },
      createMany: async (args: Row) => {
        for (const data of args.data) {
          const id = self.nextId(kind);
          map.set(id, { id, ...data });
          rec(() => map.delete(id));
        }
        return { count: args.data.length };
      },
      update: async (args: Row) => {
        const row = [...map.values()].find((r) => self.matches(r, args.where));
        if (!row) throw new Error('Record to update not found');
        const prev = { ...row };
        for (const [k, v] of Object.entries(args.data)) if (v !== undefined) row[k] = v;
        row.updatedAt = new Date();
        rec(() => {
          for (const k of Object.keys(row)) delete row[k];
          Object.assign(row, prev);
        });
        return kind === 'slip' ? self.withInclude('slip', row, args.include) : { ...row };
      },
      deleteMany: async (args: Row) => {
        const gone = [...map.values()].filter((r) => self.matches(r, args.where));
        for (const r of gone) {
          map.delete(r.id);
          rec(() => map.set(r.id, r));
        }
        return { count: gone.length };
      }
    });

    return {
      payrollSlip: table(this.slips, 'slip'),
      payrollItem: table(this.items, 'item'),
      payrollPeriod: table(this.periods, 'period'),
      user: table(this.users, 'user'),
      employeeSalaryProfile: table(this.profiles, 'profile'),
      auditLog: {
        create: async (args: Row) => {
          if (self.failAuditInsert) throw new Error('audit insert failed');
          const row = { id: self.nextId('audit'), timestamp: new Date(), ...args.data };
          self.auditLogs.push(row);
          rec(() => {
            self.auditLogs.splice(self.auditLogs.indexOf(row), 1);
          });
          return row;
        }
      },
      payrollStatusHistory: { create: async (args: Row) => { self.histories.push(args.data); return args.data; } },
      notification: { createMany: async (args: Row) => { self.notifications.push(...args.data); return { count: args.data.length }; } },
      // Tagged-template raw query: only the exact employee-code lookup and the FOR UPDATE slip locks used by
      // PayrollService are modelled.
      $queryRaw: async (strings: TemplateStringsArray, ...values: any[]) => {
        const text = strings.join('?');
        if (text.includes('LOWER("employeeCode") = LOWER(')) {
          const [organizationId, code] = values;
          return [...self.users.values()]
            .filter((u) => u.organizationId === organizationId && u.isActive === true && String(u.employeeCode ?? '').toLowerCase() === String(code).toLowerCase())
            .slice(0, 2)
            .map((u) => ({ id: u.id, employeeCode: u.employeeCode ?? null, fullName: u.fullName ?? null, department: u.department ?? null, position: u.position ?? null }));
        }
        if (!text.includes('FOR UPDATE') || !held) return [];
        let slipId: string | undefined;
        if (text.includes('"PayrollSlip"')) {
          if (text.includes('"periodId"')) {
            slipId = [...self.slips.values()].find((s) => s.periodId === values[0] && s.userId === values[1])?.id;
          } else {
            slipId = values[0];
          }
        }
        if (!slipId) return [];
        await self.acquire(`slip:${slipId}`, held);
        return [{ id: slipId }];
      }
    };
  }

  private async acquire(key: string, held: string[]) {
    if (held.includes(key)) return;
    while (this.locks.has(key)) await this.locks.get(key);
    let release!: () => void;
    this.locks.set(key, new Promise<void>((r) => (release = r)));
    held.push(key);
    (this as any)[`__release:${key}`] = release;
  }

  private releaseAll(held: string[]) {
    for (const key of held) {
      const release = (this as any)[`__release:${key}`];
      this.locks.delete(key);
      release?.();
    }
  }

  /** Non-transactional client (this.db.* in the service). */
  get db(): any {
    const base = this.client(null, null);
    return {
      ...base,
      $transaction: async (fn: (tx: any) => Promise<any>) => {
        const journal: Array<() => void> = [];
        const held: string[] = [];
        try {
          return await fn(this.client(journal, held));
        } catch (error) {
          for (const undo of journal.reverse()) undo();
          throw error;
        } finally {
          this.releaseAll(held);
        }
      }
    };
  }

  // ------------------------------------------------------------------ seeding helpers
  addPeriod(row: Row) { this.periods.set(row.id, { status: 'DRAFT', salaryStatus: 'DRAFT', ...row }); }
  addUser(row: Row) { this.users.set(row.id, { isActive: true, role: 'EMPLOYEE', ...row }); }
  addSlip(row: Row) {
    this.slips.set(row.id, {
      status: 'DRAFT', salaryStatus: 'DRAFT', totalIncome: BigInt(0), totalOther: BigInt(0), totalDeduction: BigInt(0), netSalary: BigInt(0),
      remainingAdvance: BigInt(0), ...row
    });
  }
  addItem(row: Row) { this.items.set(row.id, { order: 0, isManualOverride: false, ...row }); }
  snapshot() { return this.clone({ slips: [...this.slips.values()], items: [...this.items.values()], audit: this.auditLogs.length }); }
}
