// Only SD-entry commands backed by model-specific evidence. Shell/TTL commands
// are not interchangeable with MODSET or numbered engineering triggers.
const LABELS = {
  OPEN_DEBUG_MENU: 'DEBUG MODE', OPEN_FACTORY_DEBUG_MENU: 'FACTORY MODE',
  'SCRIPT_EN_MODE EN': 'SCRIPT MODE ON', 'SCRIPT_EN_MODE DIS': 'SCRIPT MODE OFF',
  CPU_ROM_STORE: 'CPU ROM EXPORT', DSP_ROM_STORE: 'DSP ROM EXPORT',
  DSP_USR_DAT_READ: 'DSP USER DATA EXPORT', DSP_ADJ_DAT_READ: 'DSP ADJUSTMENT EXPORT',
  CAM_LOG_DAT_READ: 'CAMERA LOG EXPORT',
};
const DEFAULT = 'OPEN_DEBUG_MENU';
const SCRIPT_ON = 'SCRIPT_EN_MODE EN', SCRIPT_OFF = 'SCRIPT_EN_MODE DIS';
const labels = c => LABELS[c] || c;
const cleanup = '操作完成并正常关机后，删除本次触发文件，避免重复执行。不要与固件升级文件或其他自动执行脚本混用。';
const commandIn = files => {
  for (const [name, data] of Object.entries(files || {})) {
    if (name.toUpperCase() === 'DEVELOP.MOD') continue;
    const match = /^\[([A-Z][A-Z0-9_ ]+)\]\s*$/.exec(atob(data));
    if (match) return {name, command: match[1]};
  }
  return null;
};
const encode = (c, eol='\r\n') => btoa(`[${c}]${eol}`);
const spec = (command, evidence, note, eol='\r\n') => ({command,evidence,note,eol});
const EXTRA = {
  'K20W': [spec('CPU_ROM_STORE','实机 ROM 导出记录 / K20W CURRENT_STATE','适用项目号 495、原机主固件 1.02.00.14。用于读取 CPU ROM 至 SD 卡，等待写卡完成。')],
  'K-30': [
    spec(SCRIPT_ON,'K30 R53：同型号实机证据及原厂启动链','按工程入口条件启动，启用后正常关机，移除触发文件再正常开机。'),
    spec(SCRIPT_OFF,'K30 R53：原厂关闭命令及注意事项','先移除 AUTORUN.524，再按工程入口条件启动；如自动关闭未生效，请在工程菜单手动关闭。'),
    spec('DSP_USR_DAT_READ','K30 R248/R249：实机 KB524.USR 131072B 回读','导出机身 DSP 用户数据至 SD（KB524.USR），不是将数据写回机身。'),
  ],
  'K-S2': [spec(SCRIPT_ON,'K-S2 v1.20 R67：已验证启用文件','按原有工程入口启动后正常关机，再移除触发文件并正常启动。')],
  'K-5 IIs': [spec('CAM_LOG_DAT_READ','K-5 IIs v1.07 R04：原厂解析器、导出函数及 CAMERA=>SD 方向已核验；待实机','导出 8192 字节相机日志至 KB541CAM.LOG；不是写入或清除机身数据。待实机验证。')],
  'K-1 II': [
    spec('DSP_ADJ_DAT_READ','K-1 II v2.51 R161：原厂 ARM 只读链已核验；待实机','内部 DSP 调整数据导出至 KB597.ADJ。待实机验证，导出的机身校准数据只在本地保存。'),
    spec('DSP_USR_DAT_READ','K-1 II v2.51 R161：原厂 ARM 只读链已核验；待实机','内部 DSP 用户数据导出至 KB597.USR。待实机验证。'),
  ],
};
const ISTD = [
  spec('CPU_ROM_STORE','*ist D v1.12：2026-10-26 实机导出 262144B','先通过原厂工程菜单启用 DEBUG MODE EN，再仅将 MODSET.TXT 放入 CF 根目录，正常开机（不要按 MENU），等待写卡完成。输出 KB321CPU.BIN。'),
  spec('DSP_ROM_STORE','*ist D v1.12：2026-10-26 实机导出 4194304B','先通过原厂工程菜单启用 DEBUG MODE EN，再仅将 MODSET.TXT 放入 CF 根目录，正常开机（不要按 MENU），等待写卡完成。输出 KB321DSP.BIN。'),
];
// Model-local static discovery only; do not turn strings into runnable files.
// The candidate list is deliberately limited to diagnostic/readout or reversible
// operations; it does not expose destructive write/clear/firmware operations.
const OLD = ['DEBUG_MODE EN','DEBUG_MODE DIS',SCRIPT_ON,SCRIPT_OFF,'CPU_ROM_STORE','DSP_ROM_STORE','DISP_REGION_CODE'];
const MID = [...OLD,'CAM_LOG_DAT_READ','CAM_LOG_DISP'];
const NEW = ['DEBUG_MODE EN','DEBUG_MODE DIS',SCRIPT_ON,SCRIPT_OFF,'CAM_LOG_DAT_READ','CAM_LOG_DISP','DEBUG_LOG_READ','EXCEPTION_LOG_READ'];
const CANDIDATES = {
  'ist D': ['KB321DSP.bin @ 0x306b64', ['DEBUG_MODE EN','DEBUG_MODE DIS',SCRIPT_ON,SCRIPT_OFF,'EEPROM_STORE']],
  'K20W': ['KB495DSP.BIN @ 0x6f727c', [...OLD,'EEPROM_STORE']],
  'K-7': ['K7_v113_decoded.reference @ 0x729e4c',MID],
  'K-5': ['K5_v116_decoded.reference @ 0x7997f8',MID],
  'K-5 II': ['K52_107_full_decoded.reference @ 0x7a01f0',MID],
  'K-5 IIs': ['K52s_107_full_decoded.reference @ 0x7a01f4',MID],
  'K-01': ['K01_v105_decoded.reference @ 0x943e58',[...MID,'NAND_STATUS_READ']],
  'K-30': ['k30_decoded.bin @ 0x8e4328',[...MID,'NAND_STATUS_READ']],
  'K-50': ['k50_decoded.bin @ 0x8e4328',[...MID,'NAND_STATUS_READ']],
  'K-70': ['K70_v116_unpacked.reference @ 0x6e62cc',[...NEW,'DISP_REGION_CODE']],
  'K-S2': ['KS2_v120_unpacked.reference @ 0x60c34c',NEW],
  'KP': ['kp_v131.decoded.bin @ 0x553ce8',[...NEW,'DISP_REGION_CODE']],
  'K-1': ['k1_v251.unpacked.bin @ 0xf008f4',[...NEW,'DISP_REGION_CODE']],
  'K-1 II': ['k1ii_v251.unpacked.bin @ 0x10008f4',[...NEW,'DISP_REGION_CODE']],
  'K-3 III': ['K33_v220_unpacked.bin @ 0x182a239',[...NEW,'SCREEN_SHOT_MENU']],
  'KF': ['firmware.unpacked.bin @ 0x6f287c',[...NEW,'DISP_REGION_CODE']],
};
function option(command, files, evidence='', note='') {
  return {command,label:labels(command),files,evidence,note};
}
function compatible(a,b) {
  const x=commandIn(a),y=commandIn(b);
  if(!x||!y||x.name!==y.name) return false;
  const rest=f=>JSON.stringify(Object.entries(f).filter(([n])=>n!==x.name).sort());
  return rest(a)===rest(b);
}
function add(entry,c) {if(!entry.commands.some(o=>o.command===c.command))entry.commands.push(c);}
export function buildEngineeringEntries(model, seasons=[]) {
  if(!model)return [];
  const entries=[];
  for(const v of model.variants||[]) {
    const files=v.files||{}, parsed=commandIn(files);
    const c=option(parsed?.command||DEFAULT,files,v.label||'现有工程模式资料库');
    const same=entries.find(e=>compatible(e.files,files)&&!e.commands.some(o=>o.command===c.command));
    if(same){add(same,c);continue;}
    entries.push({...v,files,commands:[c]});
  }
  if(!entries.length)entries.push({label:'按键进入 · 无需导出文件',files:{},commands:[option(DEFAULT,{},'现有按键教程')]});
  const main=entries[0], parsed=commandIn(main.files);
  if(parsed?.command===DEFAULT){
    const seasonal=seasons.find(s=>s.model===model.model);
    for(const v of seasonal?.variants||[]) {
      if(!['script_enable','script_disable'].includes(v.action))continue;
      const f=v.files||{}, c=commandIn(f);
      if(c&&compatible(main.files,f))add(main,option(c.command,f,'现有四季滤镜工程启用资料',c.command===SCRIPT_OFF?'先移除自动启动脚本，再按工程入口启动关闭脚本模式。':'按工程入口启动启用脚本模式，正常关机。'));
    }
    for(const s of EXTRA[model.model]||[])add(main,option(s.command,{...main.files,[parsed.name]:encode(s.command,s.eol)},s.evidence,s.note));
  }
  if(model.model==='ist D')for(const s of ISTD)add(main,option(s.command,{'MODSET.TXT':encode(s.command,s.eol)},s.evidence,s.note));
  const found=CANDIDATES[model.model];
  if(found)for(const command of found[1]){
    add(main,{...option(command,{},found[0],'仅在本型号原厂镜像的命令字符串附近发现；尚未完成解析器、权限和执行方向核验，暂不可导出。'),label:labels(command)+' · 候选',candidate:true});
  }
  return entries;
}
export function engineeringCommandDetails(command) {
  if(!command||command.command===DEFAULT)return '';
  const fileNames=Object.keys(command.files).join('、');
  const generic=command.command===SCRIPT_ON?'按该机型原有工程入口启动，启用脚本模式后正常关机。':command.command===SCRIPT_OFF?'先移除自动启动脚本，再按该机型原有工程入口启动关闭脚本模式。':command.command==='OPEN_FACTORY_DEBUG_MENU'?'按原机型工程入口启动，进入 Factory Menu；勿修改不明校准设置。':'';
  if(command.candidate)return `命令候选： [${command.command}]\n证据：${command.evidence}\n\n${command.note}`;
  return `命令： [${command.command}]\n文件：${fileNames}\n证据：${command.evidence}\n\n${command.note||generic}\n${cleanup}`;
}
