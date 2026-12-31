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
    let made: string | undefined;
    // a PDF is shown from a copy on this computer: the storage may not allow its link inside a frame on another site
    const copy = async (link: string) => {
      const res = await fetch(link);
      if (!res.ok) throw new Error('Tệp không tải được.');
      made = URL.createObjectURL(await res.blob());
      return made;
    };
    fileLink(id).then((d) => (kind === 'PDF' ? copy(d.url) : d.url))
      .then((u) => { if (live) setGot({ id, url: u }); else if (made) URL.revokeObjectURL(made); })
      .catch((e: Error) => { if (live) setGot({ id, error: e.message }); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [id, url, kind]);
  const link = url ?? (got?.id === id ? got.url : undefined);
  if (!link) return <p className="hr-note ct-file-wait">{got?.id === id && got.error ? `Chưa mở được giấy gốc. ${got.error}` : 'Đang mở giấy gốc'}</p>;
  // eslint-disable-next-line @next/next/no-img-element -- a private file behind a one-hour link, not an image Next can optimise
  // the page fills the frame: no side panel of page thumbnails, fit to the frame's width (Chrome and Edge PDF viewer)
  return kind === 'PDF' ? <iframe className="ct-file-frame" src={`${link}#navpanes=0&view=FitH`} title={`Giấy gốc ${name}`} /> : <img className="ct-file-img" src={link} alt={`Giấy gốc ${name}`} />;
}

export default ContractPaper;
