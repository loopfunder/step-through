// Compose the player’s input drawing inside a self-contained specimen sheet.
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { diagram, describeInput } from '../src/diagram.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Minimal XML sink for the same SVG primitives the browser draws.
const xml = {
  createElementNS(ns, tag) {
    const attributes = new Map(), children = [];
    return {
      ownerDocument: xml, textContent: '',
      setAttribute(key, value) { attributes.set(key, value); },
      append(child) { children.push(child); },
      toString() {
        const attrs = [...attributes].map(([k,v]) => ' ' + k + '="' + escape(v) + '"').join('');
        return '<' + tag + attrs + '>' + escape(this.textContent) + children.join('') + '</' + tag + '>';
      },
    };
  },
};
const studies = JSON.parse(readFileSync(new URL('./slot-studies.json', import.meta.url),'utf8'));
const ink = '#203f38', rust = '#a53f25', washed = '#7a9c8e', paper = '#f8f4e8';
function line(x, y, x2, y2, colour = ink, weight = 2) {
  return `<path d="M${x} ${y} L${x2} ${y2}" fill="none" stroke="${colour}" stroke-width="${weight}" stroke-linecap="round"/>`;
}
function dot(x, y, r = 4) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${paper}" stroke="${ink}" stroke-width="2"/>`;
}
function label(x, y, value, colour = ink, align = 'start', size = 12) {
  return `<text x="${x}" y="${y}" text-anchor="${align}" font-size="${size}" fill="${colour}">${escape(value)}</text>`;
}
function slotStudy(item) {
  const {size, property, target} = item.spec;
  const study = studies[item.item_id];
  const parts = [];
  let caption;
  if (study.columns) {
    const points = study.columns.flatMap((count, column) =>
      Array.from({length:count}, (_, row) => ({
        x: 20 + column * 180 / (study.columns.length-1),
        y: 63 + (row - (count-1)/2) * 17,
        column,
      })));
    for (const [a,b] of study.links) {
      const p = points[a], q = points[b];
      const jump = q.column - p.column;
      if (jump < 2) parts.push(line(p.x,p.y,q.x,q.y,washed));
      else {
        const crest = Math.max(5, 39 - jump * 5);
        parts.push(`<path d="M${p.x} ${p.y} Q${(p.x+q.x)/2} ${crest} ${q.x} ${q.y}" fill="none" stroke="${rust}" stroke-width="1.7" stroke-dasharray="4 2"/>`);
      }
    }
    for (const p of points) parts.push(dot(p.x,p.y));
    caption = property === 'saving' ? `Save ${target} · ${size} stops` : `${target} shortest paths · ${size} stops`;
  } else if (study.windows) {
    const scale = i => 21 + 178 * (i + 0.5) / size;
    for (const [i,[mid,left,right]] of study.windows.entries()) {
      const y = 39 + 13*i;
      parts.push(line(scale(left),y,scale(right),y,washed,5), dot(scale(mid),y));
    }
    caption = `${size} values · deepest ${property.slice(5)}`;
  } else if (study.shifts) {
    const counts = study.shifts, w = 172 / size;
    counts.forEach((v,i) => parts.push(line(25+w*i,81,25+w*i,77-v*42/Math.max(...counts),i===size-1?rust:washed,w*.62)));
    caption = `${target} shifts across ${size} keys`;
  } else if (study.groups) {
    let previous = study.initial;
    const height = groups => 84 - (groups-1) * 48 / (study.initial-1);
    study.groups.forEach((groups,i) => {
      const x = 21 + i*178/size, right = x+178/size;
      const y = height(groups), colour = groups === previous ? rust : ink;
      parts.push(line(x,height(previous),right,y,colour,2), dot(right,y,2.8));
      previous = groups;
    });
    caption = `${size} requests · ${target} redundant`;
  } else {
    for (const [i,[start,end,selected]] of study.bars.entries()) {
      const y = 33+i*49/(size-1);
      parts.push(line(24+start*3.5,y,24+end*3.5,y,selected?ink:rust,3));
    }
    caption = `${size} intervals · ${target} skipped`;
  }
  return parts.join('') + label(110,103,caption,ink,'middle',12);
}
export function renderThumb(item, lesson) {
  const id = item.item_id.toUpperCase();
  let art, caption, description;
  if (lesson) {
    const figure = diagram(lesson,xml,'arrow',true);
    figure.setAttribute('x',3); figure.setAttribute('y',23);
    figure.setAttribute('width',214); figure.setAttribute('height',99);
    art = String(figure); caption = lesson.algorithm.replaceAll('-',' ');
    description = lesson.title + '. ' + describeInput(lesson);
  } else {
    art = slotStudy(item); caption = item.detail.tier;
    description = item.detail.summary ?? caption;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 124" font-family="system-ui,sans-serif" role="img"><title>${escape(description)}</title><rect width="220" height="124" fill="${paper}"/>${line(12,24,208,24,washed,1)}${label(12,17,id)}${label(208,17,caption.toUpperCase(),rust,'end')}${art}</svg>\n`;
}
export const readJson = path => JSON.parse(readFileSync(path,'utf8'));
export function readItems() {
  const dir = join(root,'desk/items');
  return readdirSync(dir).filter(file=>/^a\d{3}\.json$/.test(file)).sort().map(file=>readJson(join(dir,file)));
}
export function writeThumbs(items, lessons, dir = join(root,'thumbs'), check = false) {
  const pieces = new Map(lessons.map(l=>[l.id,l]));
  const names = new Set();
  if (!check) mkdirSync(dir,{recursive:true});
  for (const item of items) {
    const lesson = pieces.get(item.item_id);
    const svg = renderThumb(item, lesson);
    if (Buffer.byteLength(svg) >= 20000) throw Error('Oversized thumbnail for ' + item.item_id);
    const files = new Set([item.detail.preview.replace(/^thumbs\//,'')]);
    if (lesson) files.add(lesson.id + '.svg');
    else files.add('slot-' + item.item_id + '.svg');
    for (const name of files) {
      if (!/^(?:slot-)?a\d{3}\.svg$/.test(name)) throw Error('Invalid preview path '+name);
      names.add(name);
      const path = join(dir,name);
      let prior;
      try { prior = readFileSync(path,'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (prior === svg) continue;
      if (check) throw Error('Stale thumbnail '+name);
      writeFileSync(path,svg);
    }
  }
  for (const name of readdirSync(dir)) {
    if (!/^(?:slot-)?a\d{3}\.svg$/.test(name) || names.has(name)) continue;
    if (check) throw Error('Obsolete thumbnail '+name);
    unlinkSync(join(dir,name));
  }
}
if (import.meta.main) {
  const dir = join(root,'lessons');
  const lessons = readdirSync(dir).filter(file=>/^a\d{3}\.json$/.test(file)).map(file=>readJson(join(dir,file)));
  writeThumbs(readItems(), lessons, undefined, process.argv.includes('--check'));
}
