/* 共享游戏逻辑：物质数据 + 棋盘生成 + 三连判定 + 消除计分
 * 与前端 app.html 中的 SUB / POOL / NO_ALL 保持一致。
 * 服务端权威：所有判定在这里完成，客户端只发意图。
 */

export const SUB = {
  'HCl':{f:'HCl',n:'盐酸',c:'acid',ion:'H⁺ + Cl⁻'},
  'H₂SO₄':{f:'H₂SO₄',n:'硫酸',c:'acid',ion:'2H⁺ + SO₄²⁻'},
  'HNO₃':{f:'HNO₃',n:'硝酸',c:'acid',ion:'H⁺ + NO₃⁻'},
  'HClO₄':{f:'HClO₄',n:'高氯酸',c:'acid',ion:'H⁺ + ClO₄⁻'},
  'HI':{f:'HI',n:'氢碘酸',c:'acid',ion:'H⁺ + I⁻'},
  'HBr':{f:'HBr',n:'氢溴酸',c:'acid',ion:'H⁺ + Br⁻'},
  'NaOH':{f:'NaOH',n:'氢氧化钠',c:'base',ion:'Na⁺ + OH⁻'},
  'KOH':{f:'KOH',n:'氢氧化钾',c:'base',ion:'K⁺ + OH⁻'},
  'Ba(OH)₂':{f:'Ba(OH)₂',n:'氢氧化钡',c:'base',ion:'Ba²⁺ + 2OH⁻'},
  'Ca(OH)₂':{f:'Ca(OH)₂',n:'氢氧化钙',c:'base',ion:'Ca²⁺ + 2OH⁻'},
  'NaCl':{f:'NaCl',n:'氯化钠',c:'salt',ion:'Na⁺ + Cl⁻'},
  'KCl':{f:'KCl',n:'氯化钾',c:'salt',ion:'K⁺ + Cl⁻'},
  'NH₄Cl':{f:'NH₄Cl',n:'氯化铵',c:'salt',ion:'NH₄⁺ + Cl⁻'},
  'NaNO₃':{f:'NaNO₃',n:'硝酸钠',c:'salt',ion:'Na⁺ + NO₃⁻'},
  'KNO₃':{f:'KNO₃',n:'硝酸钾',c:'salt',ion:'K⁺ + NO₃⁻'},
  'NH₄NO₃':{f:'NH₄NO₃',n:'硝酸铵',c:'salt',ion:'NH₄⁺ + NO₃⁻'},
  'Na₂CO₃':{f:'Na₂CO₃',n:'碳酸钠',c:'salt',ion:'2Na⁺ + CO₃²⁻'},
  'K₂CO₃':{f:'K₂CO₃',n:'碳酸钾',c:'salt',ion:'2K⁺ + CO₃²⁻'},
  '(NH₄)₂CO₃':{f:'(NH₄)₂CO₃',n:'碳酸铵',c:'salt',ion:'2NH₄⁺ + CO₃²⁻'},
  'Na₂SO₄':{f:'Na₂SO₄',n:'硫酸钠',c:'salt',ion:'2Na⁺ + SO₄²⁻'},
  'K₂SO₄':{f:'K₂SO₄',n:'硫酸钾',c:'salt',ion:'2K⁺ + SO₄²⁻'},
  '(NH₄)₂SO₄':{f:'(NH₄)₂SO₄',n:'硫酸铵',c:'salt',ion:'2NH₄⁺ + SO₄²⁻'},
  'MgSO₄':{f:'MgSO₄',n:'硫酸镁',c:'salt',ion:'Mg²⁺ + SO₄²⁻'},
  'CuSO₄':{f:'CuSO₄',n:'硫酸铜',c:'salt',ion:'Cu²⁺ + SO₄²⁻'},
  'AgNO₃':{f:'AgNO₃',n:'硝酸银',c:'salt',ion:'Ag⁺ + NO₃⁻'},
  'NH₄HCO₃':{f:'NH₄HCO₃',n:'碳酸氢铵',c:'salt',ion:'NH₄⁺ + HCO₃⁻'},
  'CH₃COOH':{f:'CH₃COOH',n:'醋酸',c:'no'},
  'H₂CO₃':{f:'H₂CO₃',n:'碳酸',c:'no'},
  'HF':{f:'HF',n:'氢氟酸',c:'no'},
  'H₂S':{f:'H₂S',n:'氢硫酸',c:'no'},
  'NH₃·H₂O':{f:'NH₃·H₂O',n:'一水合氨',c:'no'},
  'BaSO₄':{f:'BaSO₄',n:'硫酸钡',c:'no'},
  'AgCl':{f:'AgCl',n:'氯化银',c:'no'},
  'CaCO₃':{f:'CaCO₃',n:'碳酸钙',c:'no'},
  'BaCO₃':{f:'BaCO₃',n:'碳酸钡',c:'no'},
  'Cu(OH)₂':{f:'Cu(OH)₂',n:'氢氧化铜',c:'no'},
  'Mg(OH)₂':{f:'Mg(OH)₂',n:'氢氧化镁',c:'no'},
  'Fe(OH)₃':{f:'Fe(OH)₃',n:'氢氧化铁',c:'no'},
  'CuO':{f:'CuO',n:'氧化铜',c:'no'},
  'CO₂':{f:'CO₂',n:'二氧化碳',c:'no'},
  'H₂O':{f:'H₂O',n:'水',c:'no'},
  'Ag₂SO₄':{f:'Ag₂SO₄',n:'硫酸银',c:'no'},
  'CaSO₄':{f:'CaSO₄',n:'硫酸钙',c:'no'},
  'MgCO₃':{f:'MgCO₃',n:'碳酸镁',c:'no'}
};

export const POOL = {
  acid:['HCl','H₂SO₄','HNO₃','HClO₄','HI','HBr'],
  base:['NaOH','KOH','Ba(OH)₂','Ca(OH)₂'],
  salt:['NaCl','KCl','NH₄Cl','NaNO₃','KNO₃','NH₄NO₃','Na₂CO₃','K₂CO₃','(NH₄)₂CO₃','Na₂SO₄','K₂SO₄','(NH₄)₂SO₄','MgSO₄','CuSO₄','AgNO₃','NH₄HCO₃']
};

export const NO_ALL = ['CH₃COOH','H₂CO₃','HF','H₂S','NH₃·H₂O','BaSO₄','AgCl','CaCO₃','BaCO₃','Cu(OH)₂','Mg(OH)₂','Fe(OH)₃','CuO','CO₂','H₂O','Ag₂SO₄','CaSO₄','MgCO₃'];

export const DUEL_CFG = { cats:['acid','base','salt'], noPool:NO_ALL, noRate:0.30 };

function pickKey(cfg){
  const cat = (Math.random() < cfg.noRate) ? 'no' : cfg.cats[Math.floor(Math.random()*cfg.cats.length)];
  const pool = cat==='no' ? cfg.noPool : POOL[cat];
  return pool[Math.floor(Math.random()*pool.length)];
}

function catAt(board, i){
  return board[i] ? (SUB[board[i]].c === 'no' ? 'no' : 'split') : '_';
}

/* 找出所有横向/纵向 3 连及以上，只区分「能拆 split」与「不能拆 no」 */
export function findRuns(board){
  const runs=[];
  for(let r=0;r<8;r++){
    let s=0;
    for(let c=1;c<=8;c++){
      if(c===8 || catAt(board,r*8+c)!==catAt(board,r*8+s)){
        if(c-s>=3 && catAt(board,r*8+s)!=='_'){
          const idx=[]; for(let k=s;k<c;k++) idx.push(r*8+k);
          runs.push({cat:catAt(board,r*8+s),indices:idx});
        }
        s=c;
      }
    }
  }
  for(let c=0;c<8;c++){
    let s=0;
    for(let r=1;r<=8;r++){
      if(r===8 || catAt(board,s*8+c)!==catAt(board,r*8+c)){
        if(r-s>=3 && catAt(board,s*8+c)!=='_'){
          const idx=[]; for(let k=s;k<r;k++) idx.push(k*8+c);
          runs.push({cat:catAt(board,s*8+c),indices:idx});
        }
        s=r;
      }
    }
  }
  return runs;
}

export function hasValidMove(board){
  for(let i=0;i<64;i++){
    const r=Math.floor(i/8), c=i%8;
    const neighbours=[];
    if(c<7) neighbours.push(i+1);
    if(r<7) neighbours.push(i+8);
    for(const j of neighbours){
      [board[i],board[j]]=[board[j],board[i]];
      const ok=findRuns(board).some(x=>x.cat==='split');
      [board[i],board[j]]=[board[j],board[i]];
      if(ok) return true;
    }
  }
  return false;
}

export function adjacent(a,b){
  const ra=Math.floor(a/8),ca=a%8,rb=Math.floor(b/8),cb=b%8;
  return (ra===rb&&Math.abs(ca-cb)===1)||(ca===cb&&Math.abs(ra-rb)===1);
}

function buildCleanBoard(cfg){
  const b=new Array(64).fill(null);
  const grp=k=>SUB[k].c==='no'?'no':'split';
  for(let r=0;r<8;r++) for(let c=0;c<8;c++){
    const banned=new Set();
    if(c>=2 && b[r*8+c-1] && b[r*8+c-2] && grp(b[r*8+c-1])===grp(b[r*8+c-2]))
      banned.add(grp(b[r*8+c-1]));
    if(r>=2 && b[(r-1)*8+c] && b[(r-2)*8+c] && grp(b[(r-1)*8+c])===grp(b[(r-2)*8+c]))
      banned.add(grp(b[(r-1)*8+c]));
    let k,tries=0;
    do{k=pickKey(cfg);tries++}while(tries<200 && banned.has(grp(k)));
    if(banned.has(grp(k))){
      let cats=['split','no'].filter(x=>!banned.has(x));
      if(!cats.length) cats=['split','no'];
      const g=cats[Math.floor(Math.random()*cats.length)];
      if(g==='no') k=cfg.noPool[Math.floor(Math.random()*cfg.noPool.length)];
      else{
        const cat=cfg.cats[Math.floor(Math.random()*cfg.cats.length)];
        k=POOL[cat][Math.floor(Math.random()*POOL[cat].length)];
      }
    }
    b[r*8+c]=k;
  }
  return b;
}

export function generateBoard(cfg=DUEL_CFG){
  for(let attempt=0;attempt<200;attempt++){
    const b=buildCleanBoard(cfg);
    if(findRuns(b).length===0 && hasValidMove(b)) return b;
  }
  return buildCleanBoard(cfg);
}

function clearAndRefill(board,cfg){
  const indices=[...new Set(findRuns(board).filter(x=>x.cat==='split').flatMap(x=>x.indices))];
  indices.forEach(i=>board[i]=null);
  for(let c=0;c<8;c++){
    let w=7*8+c;
    for(let r=7;r>=0;r--){
      const i=r*8+c;
      if(board[i]!=null){ board[w]=board[i]; if(w!==i) board[i]=null; w-=8; }
    }
    for(let i=w;i>=c;i-=8) board[i]=pickKey(cfg);
  }
  return indices;
}

/* 计算一次成功交换后的连锁消除，返回新棋盘、动画事件、总得分、最大连击 */
export function resolveMatches(inputBoard,cfg=DUEL_CFG){
  const board=[...inputBoard];
  let combo=0,gain=0;
  const events=[];
  while(true){
    const runs=findRuns(board).filter(x=>x.cat==='split');
    if(!runs.length) break;
    combo++;
    const idx=[...new Set(runs.flatMap(x=>x.indices))];
    const ions=idx.map(i=>SUB[board[i]].ion||'');
    const g=idx.length*10*combo;
    gain+=g;
    events.push({indices:idx,ions,combo,gain:g});
    clearAndRefill(board,cfg);
    if(combo>=12) break;
  }
  return {board,events,gain,combo};
}
