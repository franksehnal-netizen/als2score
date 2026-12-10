/** Score → MusicXML 4.0 partwise, structured like MuseScore 4.7 exports. */
import type { Event, Measure, PartScore, Score, SpelledPitch } from '../notate/score';
import { Rational } from '../time/rational';

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/** Divisions per quarter = LCM of all duration denominators. */
export function computeDivisions(score: Score): number {
  let d = 1;
  for (const p of score.parts)
    for (const m of p.measures) {
      d = lcm(d, m.length.d);
      for (const v of m.voices) for (const e of v) d = lcm(d, e.duration.d);
      for (const dir of m.directions) d = lcm(d, dir.at.d);
    }
  return d;
}

const ticks = (r: Rational, div: number) => (r.n * div) / r.d;

function pitchXml(p: SpelledPitch): string {
  if (p.unpitched)
    return `<unpitched><display-step>${p.unpitched.step}</display-step><display-octave>${p.unpitched.octave}</display-octave></unpitched>`;
  return `<pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ''}<octave>${p.octave}</octave></pitch>`;
}

function eventXml(e: Event, div: number, staves: number): string[] {
  const dur = ticks(e.duration, div);
  const staff = staves > 1 ? `<staff>${e.staff}</staff>` : '';
  if (e.kind === 'rest') {
    const rest = e.wholeMeasureRest ? '<rest measure="yes"/>' : '<rest/>';
    const type = e.wholeMeasureRest ? '' : `<type>${e.type}</type>${'<dot/>'.repeat(e.dots)}`;
    const tm = e.tuplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : '';
    const nots = e.tuplet && (e.tuplet.start || e.tuplet.stop)
      ? `<notations>${e.tuplet.start ? '<tuplet type="start" bracket="yes"/>' : ''}${e.tuplet.stop ? '<tuplet type="stop"/>' : ''}</notations>`
      : '';
    return [`<note>${rest}<duration>${dur}</duration><voice>${e.voice}</voice>${type}${tm}${staff}${nots}</note>`];
  }
  return e.pitches.map((p, i) => {
    const ties = `${p.tieStop ? '<tie type="stop"/>' : ''}${p.tieStart ? '<tie type="start"/>' : ''}`;
    const tied = `${p.tieStop ? '<tied type="stop"/>' : ''}${p.tieStart ? '<tied type="start"/>' : ''}`;
    const acc = p.accidental ? `<accidental>${p.accidental}</accidental>` : '';
    const tm = e.tuplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : '';
    const head = p.unpitched?.notehead && p.unpitched.notehead !== 'normal' ? `<notehead>${p.unpitched.notehead}</notehead>` : '';
    const beams = i === 0 && e.beams ? e.beams.map((b, k) => `<beam number="${k + 1}">${b}</beam>`).join('') : '';
    const tup =
      i === 0 && e.tuplet && (e.tuplet.start || e.tuplet.stop)
        ? `${e.tuplet.start ? '<tuplet type="start" bracket="yes"/>' : ''}${e.tuplet.stop ? '<tuplet type="stop"/>' : ''}`
        : '';
    const trem = i === 0 && e.tremolo ? `<ornaments><tremolo type="single">${e.tremolo}</tremolo></ornaments>` : '';
    const nots = tied || tup || trem ? `<notations>${tied}${tup}${trem}</notations>` : '';
    return `<note>${i > 0 ? '<chord/>' : ''}${pitchXml(p)}<duration>${dur}</duration>${ties}<voice>${e.voice}</voice><type>${e.type}</type>${'<dot/>'.repeat(e.dots)}${acc}${tm}${head}${staff}${beams}${nots}</note>`;
  });
}

function directionXml(d: Measure['directions'][number], staves: number): string {
  const staff = staves > 1 ? `<staff>${d.staff}</staff>` : '';
  let type = '';
  let placement = 'above';
  if (d.kind === 'tempo')
    type = `<direction-type><metronome parentheses="no"><beat-unit>quarter</beat-unit><per-minute>${d.bpm}</per-minute></metronome></direction-type>`;
  else if (d.kind === 'rehearsal') type = `<direction-type><rehearsal enclosure="square">${esc(d.text ?? '')}</rehearsal></direction-type>`;
  else type = `<direction-type><words>${esc(d.text ?? '')}</words></direction-type>`;
  const sound = d.kind === 'tempo' ? `<sound tempo="${d.bpm}"/>` : '';
  return `<direction placement="${placement}">${type}${staff}${sound}</direction>`;
}

function attributesXml(part: PartScore, m: Measure, div: number, first: boolean): string {
  const parts: string[] = [];
  if (first) parts.push(`<divisions>${div}</divisions>`);
  if (m.keyFifths !== undefined) parts.push(`<key><fifths>${m.keyFifths}</fifths></key>`);
  if (m.timeSig) parts.push(`<time><beats>${m.timeSig[0]}</beats><beat-type>${m.timeSig[1]}</beat-type></time>`);
  if (first) {
    if (part.staves > 1) parts.push(`<staves>${part.staves}</staves>`);
    part.clefs.forEach((c, i) =>
      parts.push(
        `<clef${part.staves > 1 ? ` number="${i + 1}"` : ''}><sign>${c.sign}</sign>${c.sign === 'percussion' ? '' : `<line>${c.line}</line>`}${
          c.octaveChange ? `<clef-octave-change>${c.octaveChange}</clef-octave-change>` : ''
        }</clef>`,
      ),
    );
    if (part.staffLines) parts.push(`<staff-details><staff-lines>${part.staffLines}</staff-lines></staff-details>`);
    if (part.transpose)
      parts.push(
        `<transpose><diatonic>${part.transpose.diatonic}</diatonic><chromatic>${part.transpose.chromatic}</chromatic>${
          part.transpose.octaveChange ? `<octave-change>${part.transpose.octaveChange}</octave-change>` : ''
        }</transpose>`,
      );
  }
  return parts.length ? `<attributes>${parts.join('')}</attributes>` : '';
}

function measureXml(part: PartScore, m: Measure, div: number, first: boolean): string {
  const out: string[] = [attributesXml(part, m, div, first)];
  const mTicks = ticks(m.length, div);
  // directions attach to the first voice; placed before the event at or after their offset
  const dirs = [...m.directions].sort((a, b) => a.at.cmp(b.at));
  m.voices.forEach((voice, vi) => {
    if (vi > 0) out.push(`<backup><duration>${mTicks}</duration></backup>`);
    let pos = Rational.of(0);
    for (const e of voice) {
      if (vi === 0) while (dirs.length && dirs[0].at.le(pos)) out.push(directionXml(dirs.shift()!, part.staves));
      out.push(...eventXml(e, div, part.staves));
      pos = pos.add(e.duration);
    }
    if (pos.lt(m.length)) out.push(`<forward><duration>${ticks(m.length.sub(pos), div)}</duration></forward>`);
    if (vi === 0) while (dirs.length) out.push(directionXml(dirs.shift()!, part.staves));
  });
  return `<measure number="${m.number}">${out.join('')}</measure>`;
}

export function writeMusicXml(score: Score): string {
  const div = computeDivisions(score);
  const groupStart = new Map<string, number[]>();
  const groupStop = new Map<string, number[]>();
  score.groups.forEach((g, i) => {
    const ids = g.partIds.filter((id) => score.parts.some((p) => p.id === id));
    if (!ids.length) return;
    const first = score.parts.find((p) => ids.includes(p.id))!.id;
    const last = [...score.parts].reverse().find((p) => ids.includes(p.id))!.id;
    groupStart.set(first, [...(groupStart.get(first) ?? []), i]);
    groupStop.set(last, [...(groupStop.get(last) ?? []), i]);
  });
  const partList = score.parts
    .map((p) => {
      const starts = (groupStart.get(p.id) ?? [])
        .map(
          (i) =>
            `<part-group type="start" number="${i + 1}"><group-name>${esc(score.groups[i].name)}</group-name><group-symbol>${
              score.groups[i].symbol
            }</group-symbol><group-barline>yes</group-barline></part-group>`,
        )
        .join('');
      const stops = (groupStop.get(p.id) ?? []).map((i) => `<part-group type="stop" number="${i + 1}"/>`).join('');
      return `${starts}<score-part id="${p.id}"><part-name>${esc(p.name)}</part-name><part-abbreviation>${esc(
        p.abbr,
      )}</part-abbreviation></score-part>${stops}`;
    })
    .join('');
  const ident = [
    score.composer ? `<creator type="composer">${esc(score.composer)}</creator>` : '',
    score.arranger ? `<creator type="arranger">${esc(score.arranger)}</creator>` : '',
    '<encoding><software>als2score</software><encoding-date>' + new Date().toISOString().slice(0, 10) + '</encoding-date></encoding>',
  ].join('');
  const parts = score.parts
    .map((p) => `<part id="${p.id}">${p.measures.map((m, i) => measureXml(p, m, div, i === 0)).join('')}</part>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>${esc(score.title)}</work-title></work>${
    score.subtitle ? `<movement-title>${esc(score.subtitle)}</movement-title>` : ''
  }<identification>${ident}</identification><part-list>${partList}</part-list>
${parts}
</score-partwise>
`;
}
