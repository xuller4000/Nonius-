/* Liest STEP, IGES und BREP abseits der Oberfläche */
importScripts('occt-import-js.js');
const bereit = occtimportjs({ locateFile: (n) => n });
self.onmessage = async (e) => {
  const { id, name, daten, fein } = e.data;
  try {
    const occt = await bereit;
    const lies = /\.(igs|iges)$/i.test(name) ? 'ReadIgesFile' : /\.brep$/i.test(name) ? 'ReadBrepFile' : 'ReadStepFile';
    const r = occt[lies](new Uint8Array(daten), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: fein ? 0.0001 : 0.0008, angularDeflection: fein ? 0.04 : 0.16 });
    if (!r.success) throw new Error('unlesbar');
    const netze = r.meshes.map((m) => ({
      name: m.name, farbe: m.color,
      punkte: new Float64Array(m.attributes.position.array), normalen: m.attributes.normal ? new Float32Array(m.attributes.normal.array) : null,
      dreiecke: new Uint32Array(m.index.array), flaechen: (m.brep_faces || []).map((f) => ({ von: f.first, bis: f.last, farbe: f.color })),
    }));
    self.postMessage({ id, netze }, netze.flatMap((n) => [n.punkte.buffer, n.dreiecke.buffer]));
  } catch (f) { self.postMessage({ id, fehler: String(f && f.message || f) }); }
};
