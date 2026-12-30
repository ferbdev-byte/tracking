'use client';

import React, { useEffect, useState } from 'react';
import { fileLink } from './contractsApi';
import type { FileKind } from './contractsLogic';

/**
 * The original paper: the file on this computer while it uploads, else the stored file through a link good for one hour.
 * Nothing is fetched until the paper is on screen.
 */
export function ContractPaper({ id, kind, url, name }: { id: string; kind: FileKind; url?: string; name: string }) {
  const [got, setGot] = useState<{ id: string; url?: string; error?: string } | null>(null);
  useEffect(() => {
    if (url) return;
    let live = true;
    fileLink(id).then((d) => { if (live) setGot({ id, url: d.url }); }).catch((e: Error) => { if (live) setGot({ id, error: e.message }); });
    return () => { live = false; };
  }, [id, url]);
  const link = url ?? (got?.id === id ? got.url : undefined);
  if (!link) return <p className="hr-note ct-file-wait">{got?.id === id && got.error ? `Chưa mở được giấy gốc. ${got.error}` : 'Đang mở giấy gốc'}</p>;
  // eslint-disable-next-line @next/next/no-img-element -- a private file behind a one-hour link, not an image Next can optimise
  return kind === 'PDF' ? <iframe className="ct-file-frame" src={link} title={`Giấy gốc ${name}`} /> : <img className="ct-file-img" src={link} alt={`Giấy gốc ${name}`} />;
}

export default ContractPaper;
