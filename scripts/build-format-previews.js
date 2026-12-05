// Genera public/format-previews.json: cómo se ve un resultado de ejemplo en cada formato de resultados.
// Usa el motor de formatos del propio AIOStreams (POST /api/v1/format), con la configuración que arma el
// wizard y un resultado ficticio de una película libre. Se ejecuta a mano al cambiar los formatos o cuando
// la plantilla Tamtaro cambia los suyos:  node scripts/build-format-previews.js
import { writeFileSync } from 'node:fs';
import { buildAioConfig } from '../core/aiostreams.js';
import { normalizeOptions } from '../core/plan.js';
import { AIO_BASE, RESULT_FORMATS } from '../core/config.js';

const sample = o => ({
  id: 'sample-' + o.resolution, type: 'debrid',
  addon: { name: 'Torrentio', manifestUrl: 'https://example.org/manifest.json', enabled: true, timeout: 5000,
    preset: { id: 'sample', type: 'torrentio', options: {} } },
  filename: o.filename, size: o.gb * 1024 ** 3,
  service: { id: 'torbox', cached: true },
  torrent: { infoHash: 'a'.repeat(40), seeders: o.seeders },
  streamExpressionScore: o.score,
  parsedFile: { title: 'Big Buck Bunny', year: '2008', resolution: o.resolution, quality: o.quality, encode: o.encode,
    visualTags: o.visual, audioTags: o.audio, audioChannels: [o.channels], languages: ['English', 'Latino'],
    releaseGroup: 'Blender', seasons: [], episodes: [] }
});
const SAMPLES = [
  sample({ resolution: '2160p', filename: 'Big.Buck.Bunny.2008.2160p.WEB-DL.DDP5.1.Atmos.DV.HDR10+.H.265-Blender.mkv',
    gb: 8.4, seeders: 124, quality: 'WEB-DL', encode: 'HEVC', visual: ['HDR10+', 'DV'], audio: ['Atmos', 'DD+'], channels: '5.1', score: 120 }),
  sample({ resolution: '1080p', filename: 'Big.Buck.Bunny.2008.1080p.BluRay.DTS-HD.MA.5.1.x264-Blender.mkv',
    gb: 2.1, seeders: 310, quality: 'BluRay', encode: 'AVC', visual: [], audio: ['DTS-HD MA'], channels: '5.1', score: 70 })
];

const out = { template: '', formats: {} };
for (const id of Object.keys(RESULT_FORMATS)) {
  const built = await buildAioConfig(normalizeOptions({ platform: 'stremio', language: 'es-MX', anime: true, resultFormat: id,
    debrids: [{ service: 'torbox', key: 'x'.repeat(36) }] }));
  out.template = built.templateVersion;
  out.formats[id] = [];
  for (const stream of SAMPLES) {
    const response = await fetch(AIO_BASE + '/api/v1/format', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stream, context: { userData: built.config, title: 'Big Buck Bunny', year: 2008 } }) });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(id + ': ' + JSON.stringify(result).slice(0, 300));
    out.formats[id].push({ name: result.data.name, description: result.data.description });
  }
}
writeFileSync(new URL('../public/format-previews.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('format-previews.json: Tamtaro ' + out.template + ', ' + Object.keys(out.formats).length + ' formatos');
