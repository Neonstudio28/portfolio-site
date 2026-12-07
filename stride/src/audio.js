export class StrideAudio {
  constructor(){this.ctx=null;this.enabled=false;this.stepClock=0}
  start(){
    if(!this.ctx){
      const AC=window.AudioContext||window.webkitAudioContext;this.ctx=new AC();
      this.master=this.ctx.createGain();this.master.gain.value=.0001;
      const comp=this.ctx.createDynamicsCompressor();this.master.connect(comp).connect(this.ctx.destination);
      const osc=this.ctx.createOscillator();osc.type='sawtooth';osc.frequency.value=72;
      const filter=this.ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=260;
      this.servoGain=this.ctx.createGain();this.servoGain.gain.value=0;
      osc.connect(filter).connect(this.servoGain).connect(this.master);osc.start();
    }
    this.ctx.resume();this.enabled=true;this.master.gain.setTargetAtTime(.42,this.ctx.currentTime,.06);
  }
  stop(){if(!this.ctx)return;this.enabled=false;this.master.gain.setTargetAtTime(.0001,this.ctx.currentTime,.06)}
  toggle(){this.enabled?this.stop():this.start();return this.enabled}
  tick(freq=900,gain=.025){
    if(!this.ctx||!this.enabled)return;const t=this.ctx.currentTime;
    const src=this.ctx.createBufferSource();const buf=this.ctx.createBuffer(1,this.ctx.sampleRate*.025|0,this.ctx.sampleRate);const d=buf.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);
    src.buffer=buf;const f=this.ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=2.5;
    const g=this.ctx.createGain();g.gain.value=gain;src.connect(f).connect(g).connect(this.master);src.start(t);
  }
  update(dt,speed,running,steppingCount){
    if(!this.ctx||!this.enabled)return;
    this.servoGain.gain.setTargetAtTime(running?Math.min(.035,speed*.028+steppingCount*.004):0,this.ctx.currentTime,.08);
    this.stepClock-=dt;
    if(running&&steppingCount>0&&this.stepClock<=0){this.stepClock=.18+Math.random()*.08;this.tick(700+Math.random()*700,.012+speed*.008)}
  }
}
