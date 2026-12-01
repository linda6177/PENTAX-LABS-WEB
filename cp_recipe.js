// MakerNote 0x0235: base, five signed adjustments, flag, R/G/B curve IDs.
export function cpModeConfig(native, mode) {
  const config=native?.modes?.[mode]||{bases:[],limits:[]};
  if(mode!=='extended')return config;
  return {...config,bases:[...new Set([...config.bases,...(native?.modes?.random?.bases||[])])]};
}
function decodeCpBytes(bytes,native) {
  const base=bytes[0],controls=Array.from(bytes.slice(1,6),x=>x>=128?x-256:x),curves=Array.from(bytes.slice(7));
  const extended=cpModeConfig(native,'extended'),random=cpModeConfig(native,'random');
  if(!extended.bases.includes(base)||!native?.matrices_q8?.[base])throw Error('不支持的原厂矩阵基底：0x'+bytes[0].toString(16).padStart(2,'0').toUpperCase());
  const inRange=(limits)=>controls.every((v,i)=>v>=limits[i][0]&&v<=limits[i][1]);
  const invalid=controls.findIndex((v,i)=>v<extended.limits[i][0]||v>extended.limits[i][1]);
  if(invalid>=0)throw Error(['饱和度','色相','影调','对比度','锐度'][invalid]+'超出支持范围（-4 至 +4）。');
  if(curves.some(c=>c>2||!native.curves[c]))throw Error('最后三个 RGB 曲线字节只能为 00、01 或 02。');
  const mode=random.bases.includes(base)&&inRange(random.limits)&&new Set(curves).size===3?'random':'extended';
  return {mode,baseIndex:cpModeConfig(native,mode).bases.indexOf(base),controls,curves:curves.join(''),flag:bytes[6]};
}
export function parseCpRecipe(raw,native) {
  const value=String(raw).normalize('NFKC').replace(/\u2212/g,'-').trim();
  // Prefer named MakerNote fields when pasting a whole EXIF report.
  const named=Array.from(value.matchAll(/(?:Cross\s*Process\s*Params|正负逆冲参数)\s*[:=]\s*([^\r\n]+)/gi),m=>m[1]);
  const sources=named.length?named:[value];
  const found=new Map();let lastError;
  function consider(bytes){
    if(bytes.length!==10)return;
    try{const recipe=decodeCpBytes(bytes,native);found.set(Array.from(bytes).join(','),recipe);}catch(e){lastError=e;}
  }
  for(const source of sources){
    // Standalone 20-digit hex strings, optionally prefixed by 0x.
    for(const m of source.matchAll(/(?<![\w])(?:0x)?([0-9a-f]{20})(?![\w])/gi))consider(m[1].match(/../g).map(x=>parseInt(x,16)));
    // Maximal runs of numeric tokens; never truncate an 11-byte sequence.
    const runs=source.matchAll(/(?<![\w+\-])(?:0x[0-9a-f]{1,2}|[+-]?\d{1,3}|[0-9a-f]{1,2})(?:(?:\s*[,;:|]\s*|\s+)(?:0x[0-9a-f]{1,2}|[+-]?\d{1,3}|[0-9a-f]{1,2}))+(?![\w])/gi);
    for(const m of runs){
      const tokens=m[0].split(/[\s,;:|]+/);
      if(tokens.length!==10)continue;
      const hex=tokens.every(t=>/^(?:0x)?[0-9a-f]{1,2}$/i.test(t));
      const decimal=tokens.every(t=>/^[+-]?\d{1,3}$/.test(t)&&Number(t)>=-128&&Number(t)<=255);
      // Two-digit byte dumps conventionally use hex; decimal lists use ordinary integers.
      const preferHex=hex&&(!decimal||tokens.every(t=>t.length===2));
      if(preferHex)consider(tokens.map(t=>parseInt(t,16)));
      else if(decimal)consider(tokens.map(t=>Number(t)&255));
      else if(hex)consider(tokens.map(t=>parseInt(t,16)));
    }
    for(const m of source.matchAll(/(?<![\w-])(?:[0-9a-f]{2}-){9}[0-9a-f]{2}(?![\w-])/gi))consider(m[0].split('-').map(t=>parseInt(t,16)));
  }
  if(found.size>1)throw Error('检测到多组不同的正负逆冲参数，请只保留需要使用的一组。');
  if(found.size===1)return found.values().next().value;
  throw lastError||Error('未识别到符合正负逆冲结构的10字节参数。可直接粘贴 EXIF 文本、HEX 或十进制字节列表。');
}
