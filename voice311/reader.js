importScripts("ort.js","config.js");
ort.env.wasm.numThreads=1;
ort.env.wasm.simd=true;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths=new URL("./",self.location.href).href;
let session,phonemize;
async function load(){
 ({phonemize}=await import("./phonemes.mjs"));
 let bytes=new Uint8Array(modelBytes),offset=0;

 async function parts(files,bytes){
  let pos=0;
  for(const f of files){
   const res=await fetch(f);
   if(!res.ok)throw Error(f);
   const chunk=new Uint8Array(await res.arrayBuffer());
   bytes.set(chunk,pos);pos+=chunk.length;
   postMessage({note:'正在准备美式语音 '+Math.round(100*pos/bytes.length)+'%'});
  }
  if(pos!==bytes.length)throw Error('size');
  return bytes;
 }
 const files=(n,k)=>Array.from({length:k},(_,i)=>n+i+'.bin');
 await parts(['voice0.bin','../voice1.bin',...files('a',8),...files('b',8)],bytes);
 const wasm=await parts(files('w',6),new Uint8Array(10551547));
 ort.env.wasm.wasmPaths={'ort-wasm-simd.wasm':URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}))};
 postMessage({note:'正在启动语音…'});
 session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],enableCpuMemArena:false});
}
async function render(text,speed){
 const phones=(await phonemize(text,'en-us')).join(' ').normalize('NFD');
 const seq=[1,0];
 for(const ch of phones+(text.match(/[?!.]$/)?.[0]||'.')){
   if(Object.hasOwn(ids,ch))seq.push(...ids[ch],0);
 }
 if(seq.length<=4)throw Error('text');
 seq.push(2);
 const int=(xs,shape)=>new ort.Tensor('int64',BigInt64Array.from(xs,BigInt),shape);
 const feeds={input:int(seq,[1,seq.length]),input_lengths:int([seq.length],[1]),scales:new ort.Tensor('float32',Float32Array.of(.667,1.24/speed,.8),[3])};
 const result=await session.run(feeds);
 const raw=result[session.outputNames[0]].data;
 let peak=0;
 for(const n of raw)peak=Math.max(peak,Math.abs(n));
 if(!(peak>0))throw Error('empty');
 const pcm=new Float32Array(raw.length);
 for(let i=0;i<raw.length;i++)pcm[i]=raw[i]*.94/peak;
 return pcm;
}
let latest;
onmessage=e=>{latest=e.data;if(!busy)run()};
let busy=false;
async function run(){
 busy=true;
 try{
   if(!session)await load();
   while(latest){
    const {id,text,speed}=latest;latest=null;
    postMessage({note:'正在生成读音…'});
    const pcm=await render(text,speed);
    postMessage({id,pcm},[pcm.buffer]);
   }
 }catch(err){latest=null;postMessage({error:String(err)})}
 finally{busy=false}
}
