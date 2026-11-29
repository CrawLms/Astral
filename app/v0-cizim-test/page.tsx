"use client";

import { useEffect, useState } from "react";
import { diyagramStatikSvg } from "@/components/cizim/diyagram-motoru";
import { gomuluElYazisiCss, tahtaFontlariniHazirla } from "@/lib/el-yazisi";

const ORNEK = `<svg viewBox='0 0 800 460'>
<style>.govde{fill:#ebfbee;stroke:#2f9e44;stroke-width:3} .etiket{font-size:20px;fill:#1e1e1e}</style>
<defs>
<marker id='ok' viewBox='0 0 10 10' refX='8' refY='5' markerWidth='6' markerHeight='6' orient='auto-start-reverse'><path d='M0 1 L10 5 L0 9 z' fill='#1e1e1e'/></marker>
<linearGradient id='gok'><stop offset='0' stop-color='#d0ebff'/><stop offset='1' stop-color='#e7f5ff'/></linearGradient>
<g id='agac'><rect x='-6' y='0' width='12' height='40' fill='#a0522d' stroke='#5c3317'/><circle cx='0' cy='-8' r='22' fill='#69db7c' stroke='#2f9e44'/></g>
</defs>
<rect x='40' y='40' width='720' height='220' fill='url(#gok)'/>
<path d='M40 330 L760 330 L760 420 L40 420 Z' fill='#f08c00' data-dolgu='tarama' stroke='#1e1e1e'/>
<g stroke='#1e1e1e' stroke-width='2.5'>
<ellipse cx='400' cy='250' rx='150' ry='70' class='govde'/>
<rect x='330' y='150' width='140' height='60' rx='14' fill='#fff3bf'/>
</g>
<ellipse cx='400' cy='335' rx='160' ry='14' fill='#1e1e1e' fill-opacity='0.25'/>
<circle cx='370' cy='180' r='4' fill='#1e1e1e'/>
<circle cx='430' cy='180' r='4' fill='#1e1e1e'/>
<use href='#agac' x='110' y='270'/>
<use href='#agac' x='690' y='270'/>
<line x1='170' y1='120' x2='300' y2='200' stroke='#1e1e1e' stroke-width='1.5' marker-end='url(#ok)'/>
<text x='60' y='110' class='etiket' style='font-weight:bold;fill:#e03131'>Gövde</text>
<text x='600' y='100' font-size='20'><tspan x='600' dy='0'>Çok satırlı</tspan><tspan x='600' dy='1.3em' font-weight='bold' fill='#1971c2'>ışık ağı</tspan></text>
<rect x='280' y='60' width='240' height='46' rx='10' fill='#fff0f6' stroke='#e03131'/>
<text x='400' y='92' text-anchor='middle' font-size='30' font-weight='bold' fill='#e03131'>FOTOSENTEZ</text>
<text x='400' y='400' text-anchor='middle' font-size='20' opacity='0.6'>Toprak katmanı (tarama)</text>
</svg>`;

export default function Sayfa() {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    tahtaFontlariniHazirla();
    gomuluElYazisiCss().then((css) => setSvg(diyagramStatikSvg([ORNEK], "test-1", 1000, 540, css)));
  }, []);
  return (
    <main className="flex flex-col gap-4 p-4">
      <h1 className="text-lg font-semibold">Motor çıktısı (değerlendirici görüntüsü)</h1>
      {svg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img id="motor" alt="Motor çıktısı" width={1000} height={540} className="border" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />
      )}
      <h2 className="text-lg font-semibold">Ham SVG</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="Ham SVG" width={800} height={460} className="border" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(ORNEK.replace("<svg ", "<svg xmlns='http://www.w3.org/2000/svg' "))}`} />
    </main>
  );
}
