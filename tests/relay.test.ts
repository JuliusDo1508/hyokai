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
