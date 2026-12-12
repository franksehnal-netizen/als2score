/** Small DOM-free XML tree over saxes (same parser in browser and Node). */
import { SaxesParser } from 'saxes';

export interface XNode {
  name: string;
  attrs: Record<string, string>;
  children: XNode[];
  /** concatenated direct text content, trimmed */
  text: string;
}

export function parseXmlTree(text: string): XNode {
  const root: XNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack: XNode[] = [root];
  const p = new SaxesParser({ xmlns: false });
  p.on('error', (e) => {
    throw e;
  });
  p.on('opentag', (tag) => {
    const node: XNode = { name: tag.name, attrs: { ...(tag.attributes as Record<string, string>) }, children: [], text: '' };
    stack[stack.length - 1].children.push(node);
    stack.push(node);
  });
  p.on('text', (t) => {
    stack[stack.length - 1].text += t;
  });
  p.on('cdata', (t) => {
    stack[stack.length - 1].text += t;
  });
  p.on('closetag', () => {
    const n = stack.pop()!;
    n.text = n.text.trim();
  });
  p.write(text).close();
  const top = root.children[0];
  if (!top) throw new Error('Prázdný XML dokument');
  return top;
}

export const child = (n: XNode, name: string): XNode | undefined => n.children.find((c) => c.name === name);
export const children = (n: XNode, name: string): XNode[] => n.children.filter((c) => c.name === name);
export const childText = (n: XNode, name: string): string | undefined => child(n, name)?.text;
