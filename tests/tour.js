// Run with bun tests/tour.js. Simulate button edges on the same clock as gameplay.
import {readFileSync} from 'fs';
import {runInNewContext} from 'vm';
import assert from 'assert/strict';

const noop=()=>{};
const node={parentNode:{},getContext:()=>new Proxy({},{get:()=>noop}),addEventListener:noop,setAttribute:noop};
const env={window:node,document:{...node,createElement:()=>node,getElementById:()=>node,querySelector:()=>node},
  Image:class{},navigator:{},requestAnimationFrame:noop,assert,console};

function exercise() {
  function solve() {
    switch(game.name) {
      case 'JUMP!': return !g.air && (Math.abs(t-1.25)<.04||Math.abs(t-3.1)<.04);
      case 'DIVE!': return g.y>391 && g.v>0;
      case 'SNAP!': return Math.abs(beeX()-g.center)<76;
      case 'CHOMP!': return true;
      case 'COUNT!': return g.answer<g.count;
      case 'LAUNCH!': return t>g.go+.3;
      case 'FLIP!': return g.pattern.some((lane,i)=>rockX(i)>415&&rockX(i)<521&&lane===g.lane);
      case 'SLING!': return cos(orbit()-g.goal)>.99;
      case 'STACK!': return Math.abs(blockX()-640)<40;
      case 'REEL IN!': return g.y>reelY()+34 && g.v>0;
      case 'ON BEAT!': return pulseY(g.hits)>=528;
      case 'REMEMBER!': return t>1.85 && slot()===g.prize;
      case 'PRIZE BOX!': return cos(angleAt(g.prize))>.97;
      case 'FETCH!': return g.side!==g.items[g.hits];
      case 'PUP PUTT!': return abs(power()-g.target)<.08;
      case 'JACKPOT!': return middle()===g.match;
      case 'SKY VAULT!': return cos(islandAngle(g.hits))>.98;
      case 'NIGHT DRIVE!': return g.side===g.items[g.hits];
      case 'WARP GATES!': return g.pos!==g.gates[g.hits];
      case 'PEARL RUSH!': return g.v>=0 && g.y>g.pearls[g.hits]+42;
      default: throw Error(game.name);
    }
  }
  loaded=3;
  for(const fps of [30,60,120]){
    start();
    const seen=new Set();
    for(let n=1;n<=80;n++){
      assert.equal(round,n);
      assert.equal(Boolean(game.boss),n%5===0);
      seen.add(game.name);
      render();
      while(state==='brief')advance(1/fps);
      let nextPress=0;
      while(state==='live'){
        if(t>=nextPress && solve()){
          game.press();
          nextPress=t+.15*speed;
        }
        advance(1/fps);
      }
      render();
      assert(won,game.name+' '+t+' '+JSON.stringify(g));
      while(state==='result')advance(1/fps);
      if(n===20){assert.equal(seen.size,20);assert.equal(state,'clear');next();}
    }
    assert.equal(seen.size,games.length+bosses.length);
    console.log(seen.size+' games, 80 rounds at '+fps+' fps, speed up to '+speed+'x');
  }
  start();
  for(let i=0;i<3;i++){
    while(state==='brief'||state==='live')advance(1/30);
    assert.equal(lives,2-i);
    while(state==='result')advance(1/30);
  }
  assert.equal(state,'over');
  start();
  assert.equal(lives,3);
  assert.equal(score,0);
  assert(best>0);
}
const code=readFileSync('arcade.js','utf8');
runInNewContext(code.slice(0,code.lastIndexOf('})();'))+'('+exercise.toString()+')();})();',env,{timeout:10000});
