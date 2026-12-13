import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { Harbor } from '../relay/worker.mjs';

function fixture(){
  const all=[];
  const service=new Harbor({getWebSockets:tag=>all.filter(s=>s.data.room===tag)});
  const add=(room,id)=>{
    const ws={data:{room,id},readyState:1,messages:[],
      deserializeAttachment(){return this.data;},
      serializeAttachment(v){this.data=v;},
      send(raw){this.messages.push(typeof raw==='string'?JSON.parse(raw):Array.from(new Uint8Array(raw)));},
      close(){this.readyState=3;}};
    all.push(ws);
    return ws;
  };
  return {add,service};
}

test('relay rejects other origins and invalid room paths before allocating a room',()=>{
  const env={ORIGIN:'https://juliusdo1508.github.io'};
  const request=(path,origin)=>new Request('https://example.com/v5/'+path,{headers:{Origin:origin}});
  assert.equal(worker.fetch(request('ABCDE/host','https://other.example'),env).status,403);
  assert.equal(worker.fetch(request('A0BCD/host',env.ORIGIN),env).status,404);
  assert.equal(worker.fetch(request('ABCDE/guest',env.ORIGIN),env).status,426);
});

test('listing belongs to its actual host, remains private until advertised, and disappears on departure',()=>{
  const {add,service}=fixture(), host=add('ABCDE',0), guest=add('ABCDE',1), viewer=add('open',-1);
  const ad=JSON.stringify({type:'list',value:{code:'WRONG',name:'Kai',max:3,count:2,started:false}});
  service.webSocketMessage(guest,ad);
  assert.equal(viewer.messages.length,0);
  service.webSocketMessage(host,ad);
  assert.equal(viewer.messages[0].value.code,'ABCDE');
  host.close();
  service.webSocketClose(host);
  assert.deepEqual(viewer.messages[1],{type:'leave',peerId:'ABCDE'});
  assert.equal(guest.readyState,3);
});

test('binary snapshots only reach targets, input only reaches the host, and rooms cannot cross',()=>{
  const {add,service}=fixture(), host=add('ABCDE',0), a=add('ABCDE',1), b=add('ABCDE',2), other=add('DEFGH',1);
  service.webSocketMessage(host,new Uint8Array([4,17,92]).buffer);
  assert.deepEqual(b.messages,[[0,17,92]]);
  assert.deepEqual(a.messages,[]);
  const input=new Uint8Array(13).fill(7);
  service.webSocketMessage(a,input.buffer);
  assert.deepEqual(host.messages,[[1,...Array(12).fill(7)]]);
  assert.equal(b.messages.length,1);
  service.webSocketMessage(a,JSON.stringify({type:'crew',peerId:'0',target:['2','0'],value:{type:'hello'}}));
  assert.equal(b.messages.length,1);
  assert.equal(host.messages[1].peerId,'1');
  assert.equal(other.messages.length,0);
  service.webSocketMessage(a,new Uint8Array(1000).buffer);
  assert.equal(a.readyState,3);
});

test('regional rooms share one route per code and only hosts may request placement',()=>{
  const env = { ORIGIN:'https://game.example', CREW:{
    idFromName:key=>key,
    get:(id,opts)=>({fetch:()=>[id,opts?.locationHint]}),
  }};
  const route=path=>worker.fetch(new Request('https://relay.example/'+path,{
    headers:{Origin:env.ORIGIN,Upgrade:'websocket'},
  }),env);
  assert.deepEqual(route('v6/ABCDE/host?region=apac-se'),['hyokai-v6-ABCDE','apac-se']);
  assert.deepEqual(route('v6/ABCDE/guest?region=wnam'),['hyokai-v6-ABCDE',undefined]);
  assert.deepEqual(route('v6/ABCDE/host?region=invalid'),['hyokai-v6-ABCDE',undefined]);
  assert.deepEqual(route('v6/FGHJK/host'),['hyokai-v6-FGHJK',undefined]);
  assert.deepEqual(route('v6/open'),['hyokai-v6-open',undefined]);
  assert.deepEqual(route('v5/ABCDE/host'),['hyokai-v5',undefined]);
  assert.equal(route('internal').status,404);
});

test('regional hosts publish only validated public ads and clear them on disconnect',async()=>{
  const lobby=fixture(), room=fixture();
  const viewer=lobby.add('open',-1), host=room.add('ABCDE',0), guest=room.add('ABCDE',1);
  host.data.regional=guest.data.regional=true;
  let pending;
  room.service.state.waitUntil=p=>{pending=p};
  room.service.env={CREW:{idFromName:key=>key,get:key=>({
    fetch:(url,opts)=>{
      assert.equal(key,'hyokai-v6-open');
      return lobby.service.fetch(new Request(url,opts));
    },
  })}};
  const ad=JSON.stringify({type:'list',value:{name:'Kai',max:2,count:1,started:false}});
  room.service.webSocketMessage(guest,ad);
  room.service.webSocketMessage(host,new Uint8Array([2,19,33]).buffer);
  assert.equal(pending,undefined);
  room.service.webSocketMessage(host,ad);
  await pending;
  assert.equal(lobby.service.entries.size,1);
  assert.equal(viewer.messages[0].value.code,'ABCDE');
  host.close();
  room.service.webSocketClose(host);
  await pending;
  assert.equal(lobby.service.entries.size,0);
  assert.deepEqual(viewer.messages[1],{type:'leave',peerId:'ABCDE'});
});
