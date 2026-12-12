import { readFileSync } from 'node:fs';
import { validateXML } from 'xmllint-wasm';

const dir = new URL('../schema/', import.meta.url);
const schemaFile = (f: string) => ({ fileName: f, contents: readFileSync(new URL(f, dir), 'utf8') });

/** MusicXML 4.0 XSD errors (empty = valid). */
export async function xsdErrors(xml: string): Promise<string[]> {
  const res = await validateXML({
    xml: [{ fileName: 'score.musicxml', contents: xml.replace(/<!DOCTYPE[^>]*>/, '') }],
    schema: [schemaFile('musicxml.xsd')],
    preload: [schemaFile('xml.xsd'), schemaFile('xlink.xsd')],
  });
  return res.errors.map((e) => e.rawMessage);
}
