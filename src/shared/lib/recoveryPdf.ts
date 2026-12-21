function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function buildRecoveryKitPdfBytes(params: {
  vaultId: string;
  createdAt: string;
  recoveryKey: string;
}): Uint8Array {
  const { vaultId, createdAt, recoveryKey } = params;

  const lines: Array<{ text: string; size: number; font: 'F1' | 'F2'; x: number; y: number }> = [
    { text: 'PICORTEX EMERGENCY RECOVERY KIT', size: 18, font: 'F2', x: 54, y: 730 },
    {
      text: 'Zero-Knowledge AES-256-GCM Encrypted Markdown Workspace',
      size: 11,
      font: 'F1',
      x: 54,
      y: 710,
    },
    {
      text: '--------------------------------------------------------------------',
      size: 10,
      font: 'F1',
      x: 54,
      y: 692,
    },
    { text: `Vault ID:     ${vaultId}`, size: 10, font: 'F1', x: 54, y: 668 },
    { text: `Created At:   ${createdAt}`, size: 10, font: 'F1', x: 54, y: 652 },
    {
      text: 'YOUR MASTER RECOVERY KEY (KEEP OFFLINE & PRIVATE):',
      size: 11,
      font: 'F2',
      x: 54,
      y: 616,
    },
    { text: recoveryKey, size: 14, font: 'F2', x: 54, y: 592 },
    {
      text: '--------------------------------------------------------------------',
      size: 10,
      font: 'F1',
      x: 54,
      y: 570,
    },
    { text: 'HOW TO RECOVER YOUR VAULT:', size: 11, font: 'F2', x: 54, y: 542 },
    {
      text: '1. Open Picortex on any macOS, Linux, or Windows device.',
      size: 10,
      font: 'F1',
      x: 54,
      y: 522,
    },
    {
      text: '2. On the Vault Lock Screen, select "Recover with Recovery Key".',
      size: 10,
      font: 'F1',
      x: 54,
      y: 504,
    },
    {
      text: '3. Enter the Recovery Key above and choose a new passphrase.',
      size: 10,
      font: 'F1',
      x: 54,
      y: 486,
    },
    {
      text: 'IMPORTANT: Picortex has no servers and cannot reset your passphrase.',
      size: 10,
      font: 'F2',
      x: 54,
      y: 452,
    },
    {
      text: 'Store this document in a password manager, safe, or offline USB drive.',
      size: 10,
      font: 'F1',
      x: 54,
      y: 436,
    },
  ];

  const streamOps = [
    '0.96 0.94 0.99 rg',
    '44 578 524 58 re f',
    '0.40 0.31 0.64 RG',
    '1 w',
    '44 578 524 58 re S',
    '0.11 0.11 0.13 rg',
    ...lines.map(
      (l) => `BT /${l.font} ${l.size} Tf ${l.x} ${l.y} Td (${escapePdfText(l.text)}) Tj ET`,
    ),
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj',
    `4 0 obj\n<< /Length ${streamOps.length} >>\nstream\n${streamOps}\nendstream\nendobj`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

export function downloadRecoveryKitPdf(params: {
  vaultId: string;
  createdAt: string;
  recoveryKey: string;
}): void {
  const bytes = buildRecoveryKitPdfBytes(params);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `picortex-recovery-kit-${params.vaultId.slice(0, 8)}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
