import { fromBuffer, type Entry, type ZipFile } from 'yauzl';
import readWorkbook from 'read-excel-file/node';

const maxInflatedBytes = 2 * 1024 * 1024;

function inspectArchive(buffer: Buffer) {
  return new Promise<void>((resolve, reject) => {
    fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error || !zip) { reject(new Error('Invalid XLSX archive')); return; }
      inspectEntries(zip, resolve, reject);
    });
  });
}

function inspectEntries(zip: ZipFile, resolve: () => void, reject: (error: Error) => void) {
  const entries = new Set<string>();
  let inflated = 0;
  let cells = 0;
  let worksheets = 0;
  function fail(message: string) {
    zip.close();
    reject(new Error(message));
  }
  if (zip.entryCount > 80) {
    fail('Workbook contains too many archive entries');
    return;
  }
  zip.once('error', () => fail('Invalid XLSX archive'));
  zip.once('end', () => {
    if (!entries.has('xl/workbook.xml') || !worksheets) fail('No XLSX worksheets found');
    else resolve();
  });
  zip.on('entry', (entry: Entry) => {
    if (entries.has(entry.fileName) || entry.isEncrypted() ||
        /(^|\/)(?:externalLinks|vbaProject\.bin)(\/|$)/i.test(entry.fileName)) {
      fail('Workbook contains duplicate, encrypted or external data');
      return;
    }
    entries.add(entry.fileName);
    inflated += entry.uncompressedSize;
    if (inflated > maxInflatedBytes) {
      fail('Workbook exceeds the decompressed size limit');
      return;
    }
    if (entry.fileName.endsWith('/')) { zip.readEntry(); return; }
    if (!/\.(?:xml|rels)$/i.test(entry.fileName)) { fail('Workbook contains unsupported attachments'); return; }
    zip.openReadStream(entry, (error, stream) => {
      if (error || !stream) { fail('Invalid workbook entry'); return; }
      const chunks: Buffer[] = [];
      let bytes = 0;
      stream.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > entry.uncompressedSize || bytes > maxInflatedBytes) {
          stream.destroy();
          fail('Workbook entry exceeds its declared size');
        } else {
          chunks.push(chunk);
        }
      });
      stream.once('error', () => fail('Invalid compressed workbook entry'));
      stream.once('end', () => {
        let xml: string;
        try {
          xml = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
        } catch {
          fail('Workbook XML must use UTF-8');
          return;
        }
        if (/\0|<!DOCTYPE|<!ENTITY|TargetMode\s*=\s*["']External["']/i.test(xml)) {
          fail('Workbook XML contains unsupported content');
          return;
        }
        if (/^xl\/worksheets\/[^/]+\.xml$/i.test(entry.fileName)) {
          worksheets++;
          if (/<(?:[\w.-]+:)?f(?:\s|\/?>)/i.test(xml)) { fail('Remove spreadsheet formulas before importing'); return; }
          for (const match of xml.matchAll(/<(?:[\w.-]+:)?c\s[^>]*\br\s*=\s*["']([A-Z]{1,3})(\d+)["']/gi)) {
            const column = [...match[1].toUpperCase()].reduce((value, char) => value * 26 + char.charCodeAt(0) - 64, 0);
            if (++cells > 20_000 || column > 64 || Number(match[2]) > 151) {
              fail('Workbook exceeds 150 data rows or 64 columns per sheet');
              return;
            }
          }
          if (worksheets > 12) { fail('Use a workbook with at most 12 worksheets'); return; }
        }
        zip.readEntry();
      });
    });
  });
  zip.readEntry();
}

export async function openCalendarWorkbook(base64: string, name: string, format: string) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length > 174_768) {
    throw new Error('Choose an XLSX file up to 128 KB');
  }
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length > 128_000) throw new Error('Choose an XLSX file up to 128 KB');
  await inspectArchive(buffer);
  const sheets = await readWorkbook(buffer, { trim: false, parseNumber: (value) => value });
  const names = sheets.map(({ sheet }) => sheet);
  const selected = sheets.find(({ sheet }) => sheet === name);
  if (!selected) {
    if (name) throw new Error('Select an existing worksheet');
    return { names };
  }
  const csv = selected.data.map((row) => row.map((cell) => {
    let value = String(cell ?? '');
    if (cell instanceof Date) {
      const [date, time] = cell.toISOString().split('T');
      if (time !== '00:00:00.000Z') value = 'Excel date contains a time';
      else {
        const [year, month, day] = date.split('-');
        value = format === 'DD/MM/YYYY' ? `${day}/${month}/${year}` :
          format === 'MM/DD/YYYY' ? `${month}/${day}/${year}` : date;
      }
    }
    return `"${value.replace(/"/g, '""')}"`;
  }).join(',')).join('\r\n');
  return { names, csv };
}
