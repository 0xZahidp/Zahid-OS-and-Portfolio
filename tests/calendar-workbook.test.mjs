import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { openCalendarWorkbook } from '../src/lib/calendar/workbook.ts';

async function makeWorkbook(cell = '<c r="A2" t="inlineStr"><is><t>0012</t></is></c>') {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>');
  zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="xl/workbook.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"/></Relationships>');
  zip.file('xl/workbook.xml', '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Synthetic" sheetId="1" r:id="rId1"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"/></Relationships>');
  zip.file('xl/worksheets/sheet1.xml', `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>id</t></is></c></row><row r="2">${cell}</row></sheetData></worksheet>`);
  return zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
}

test('XLSX offers sheet selection and preserves a text identifier', async () => {
  const archive = await makeWorkbook();
  assert.deepEqual(await openCalendarWorkbook(archive, '', 'YYYY-MM-DD'), { names: ['Synthetic'] });
  assert.match((await openCalendarWorkbook(archive, 'Synthetic', 'YYYY-MM-DD')).csv, /"0012"/);
});

test('XLSX rejects cached formulas and extreme worksheet addresses', async () => {
  await assert.rejects(openCalendarWorkbook(await makeWorkbook('<c r="A2"><f>1+1</f><v>2</v></c>'), '', 'YYYY-MM-DD'), /formulas/);
  await assert.rejects(openCalendarWorkbook(await makeWorkbook('<c r="XFD1048576"><v>1</v></c>'), '', 'YYYY-MM-DD'), /150 data rows/);
  await assert.rejects(openCalendarWorkbook('AQID', '', 'YYYY-MM-DD'), /Invalid XLSX archive/);
});
