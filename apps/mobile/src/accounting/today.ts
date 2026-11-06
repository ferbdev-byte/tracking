/** Today in Vietnam (yyyy-mm-dd), the same as the web's `today()` that the shared "Ghi nhanh" parser uses. */
export const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
