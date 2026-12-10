import { describe, expect, it } from 'vitest';
import { parseAls } from '../../../src/core/parse/parseAls';
import { expandClips } from '../../../src/core/prepare/expandClips';
import { quantizeNaive } from '../../../src/core/quantize/quantize';
import { buildSimpleScore } from '../../../src/core/notate/simple';
import { writeMusicXml } from '../../../src/core/write/musicxml';
import { makeAls } from '../../helpers/makeAls';

function measures(xml: string): string[] {
  return [...xml.matchAll(/<measure number="(\d+)"[^>]*>([\s\S]*?)<\/measure>/g)].map((m) => m[2]);
}
const durSum = (m: string) =>
  [...m.matchAll(/<note>(?:(?!<\/note>)[\s\S])*?<duration>(\d+)<\/duration>/g)]
    .filter((x) => !x[0].includes('<chord/>'))
    .reduce((a, x) => a + Number(x[1]), 0);

describe('single track → minimal MusicXML', () => {
  const set = parseAls(
    makeAls({
      version: 12,
      tracks: [
        {
          id: 1,
          kind: 'midi',
          name: 'Flute',
          clips: [{ time: 0, currentEnd: 8, notes: [{ pitch: 60, time: 3.5, duration: 1, velocity: 100, enabled: true }] }],
        },
      ],
    }),
  );
  const { notes } = expandClips(set.tracks[0]);
  const { score } = buildSimpleScore(quantizeNaive(notes), { title: 'Test', partName: 'Flute', timeSig: [4, 4] });
  const xml = writeMusicXml(score);
  const div = Number(/<divisions>(\d+)<\/divisions>/.exec(xml)![1]);

  it('is MusicXML 4.0 partwise', () => {
    expect(xml).toContain('<score-partwise version="4.0">');
    expect(xml).toContain('<part-name>Flute</part-name>');
  });
  it('ties the note across the barline', () => {
    const ms = measures(xml);
    expect(ms).toHaveLength(2);
    expect(ms[0]).toMatch(/<tie type="start"\/>/);
    expect(ms[1]).toMatch(/<tie type="stop"\/>/);
    expect(ms[0]).toMatch(/<step>C<\/step><octave>4<\/octave>/);
  });
  it('fills every measure exactly', () => {
    for (const m of measures(xml)) expect(durSum(m)).toBe(4 * div);
  });
});
