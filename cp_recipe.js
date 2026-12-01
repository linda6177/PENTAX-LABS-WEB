// MakerNote 0x0235: base, five signed adjustments, flag, R/G/B curve IDs.
export function cpModeConfig(native, mode) {
  const config=native?.modes?.[mode]||{bases:[],limits:[]};
  if(mode!=='extended')return config;
  return {...config,bases:[...new Set([...config.bases,...(native?.modes?.random?.bases||[])])]};
}
export function parseCpRecipe(raw,native) {
  const value=String(raw).trim();
  let hex;
  if(/^[0-9a-f]{20}$/i.test(value))hex=value;
  else if(/^[0-9a-f]{2}(?:(?:\s+|\s*,\s*)[0-9a-f]{2}){9}$/i.test(value))hex=value.replace(/[\s,]/g,'');
  else throw Error('请输入正好 10 个十六进制字节（20 个 HEX 字符），可用空格或逗号分隔。');
  const bytes=Uint8Array.from(hex.match(/../g),x=>parseInt(x,16));
  const base=bytes[0],controls=Array.from(bytes.slice(1,6),x=>x>=128?x-256:x),curves=Array.from(bytes.slice(7));
  const extended=cpModeConfig(native,'extended'),random=cpModeConfig(native,'random');
  if(!extended.bases.includes(base)||!native?.matrices_q8?.[base])throw Error('不支持的原厂矩阵基底：0x'+bytes[0].toString(16).padStart(2,'0').toUpperCase());
  const inRange=(limits)=>controls.every((v,i)=>v>=limits[i][0]&&v<=limits[i][1]);
  const invalid=controls.findIndex((v,i)=>v<extended.limits[i][0]||v>extended.limits[i][1]);
  if(invalid>=0)throw Error(['饱和度','色相','影调','对比度','锐度'][invalid]+'超出支持范围（-4 至 +4）。');
  if(bytes[6]!==0)throw Error('第 7 字节是内部标志，目前仅支持 00。');
  if(curves.some(c=>c>2||!native.curves[c]))throw Error('最后三个 RGB 曲线字节只能为 00、01 或 02。');
  const mode=random.bases.includes(base)&&inRange(random.limits)&&new Set(curves).size===3?'random':'extended';
  return {mode,baseIndex:cpModeConfig(native,mode).bases.indexOf(base),controls,curves:curves.join('')};
}
