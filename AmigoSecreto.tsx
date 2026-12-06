import React,{useState,useEffect} from 'react';
export default function AmigoSecreto({supabase,close}:any){
const [adm,A]=useState(false),[secret,S]=useState(''),[data,D]=useState<any>(null),[code,C]=useState(new URLSearchParams(location.search).get('amigo')||''),[result,R]=useState<any>(null),[error,E]=useState(''),[busy,B]=useState(false),[nome,N]=useState(''),[tel,T]=useState(''),[selected,P]=useState(''),[message,M]=useState<any>(null);
const [linked,SL]=useState(false),[declined,SD]=useState(false),[inviteValid,IV]=useState<boolean|null>(null);
const [personalCode,SPC]=useState(''),[acceptedPhone,SAP]=useState(''),[consultCode,SCC]=useState(''),[consultResult,SCR]=useState<any>(null),[manualCode,SMC]=useState('');
const [recoveryStatus,RS]=useState<'consultando'|'disponivel'|'indisponivel'>('consultando'),[recoveryData,RD]=useState<any>(null);
const normalizePersonal=(x:string)=>x.replace(/[^a-fA-F0-9]/g,'').toUpperCase();
const codeHash=async(x:string)=>{const bytes=new TextEncoder().encode(normalizePersonal(x));const digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');};
const newPersonalCode=()=>{const bytes=crypto.getRandomValues(new Uint8Array(12));return Array.from(bytes,b=>b.toString(16).padStart(2,'0').toUpperCase()).join('').match(/.{1,4}/g)!.join('-');};
const decryptPersonal=async(d:any,x:string)=>{const code=normalizePersonal(x);if(!/^[A-F0-9]{24}$/.test(code))throw new Error('Informe o código pessoal completo (24 caracteres).');const openpgp=await import('openpgp');const priv=await openpgp.readPrivateKey({armoredKey:d.chave});const key=await openpgp.decryptKey({privateKey:priv,passphrase:code});const bytes=Uint8Array.from(atob(d.cifrado.replace(/\s/g,'')),c=>c.charCodeAt(0));const message=await openpgp.readMessage({binaryMessage:bytes});const plain=await openpgp.decrypt({message,decryptionKeys:key,format:'utf8'});return String(plain.data);};

const convite=code.startsWith('v-')?code.slice(2):'';
const linkSorteio=/^[0-9a-f]{24}$/i.test(new URLSearchParams(location.search).get('amigo')||'')?(new URLSearchParams(location.search).get('amigo')||'').toLowerCase():'';
const recuperar=code==='recuperar';
const recuperarId=new URLSearchParams(location.search).get('participante')||'';
useEffect(()=>{
 if(!recuperar)return;
 let active=true;
 RS('consultando');RD(null);
 (async()=>{
  try{
   if(!/^[0-9a-f-]{36}$/i.test(recuperarId))throw new Error('Participante inválido');
   const codigoSalvo=localStorage.getItem('fda_amigo_codigo_pessoal_'+recuperarId)||'';
   if(!/^[0-9A-F]{24}$/.test(normalizePersonal(codigoSalvo)))throw new Error('Código não salvo neste navegador');
   const {data:d,error:e}=await supabase.rpc('fda_amigo_validar_codigo_salvo',{p_id:recuperarId,p_codigo_hash:await codeHash(codigoSalvo)});
   if(e)throw e;
   if(active){RD({...d,codigo:codigoSalvo});RS('disponivel');}
  }catch(e){if(active)RS('indisponivel');}
 })();
 return()=>{active=false;};
},[recuperar,recuperarId,supabase]);
useEffect(()=>{if(!convite)return;let active=true;supabase.rpc('fda_amigo_validar_convite',{p_convite:convite}).then(({data,error}:any)=>{if(active)IV(!error&&data===true);});return()=>{active=false;};},[convite,supabase]);
const browserKey=()=>{let k=localStorage.getItem('fda_amigo_browser');if(!k){k=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem('fda_amigo_browser',k);}return k;};
const bind=async()=>{B(true);E('');try{const code=newPersonalCode();const openpgp=await import('openpgp');const keys=await openpgp.generateKey({type:'rsa',rsaBits:2048,userIDs:[{name:'Amigo Secreto FDA'}],passphrase:normalizePersonal(code)});const {data:d,error:e}=await supabase.rpc('fda_amigo_aceitar_seguro',{p_convite:convite,p_navegador:browserKey(),p_chave_publica:keys.publicKey,p_chave_privada:keys.privateKey,p_codigo_hash:await codeHash(code)});if(e)throw e;localStorage.setItem('fda_amigo_codigo_pessoal_'+d.id,code);SPC(code);SAP(d.telefone||'');SL(true);SD(false);IV(false);}catch(e:any){E(e.message||'Não foi possível confirmar o convite.');}finally{B(false);}};
const decline=async()=>{B(true);E('');try{const {error:e}=await supabase.rpc('fda_amigo_recusar',{p_convite:convite});if(e)throw e;SD(true);IV(false);}catch(e:any){E(e.message);}finally{B(false);}};
const [abaAdmin,ABA]=useState<'participantes'|'sorteio'|'envios'|'consulta'>('participantes');
const [agenda,G]=useState<any[]>([]);
const [groups,Q]=useState<any[]|null>(null);
const run=async(action:string,extra:any={})=>{B(true);E('');try{const {data:d,error:e}=await supabase.rpc('fda_amigo_grupo',{p_secret:secret,p_action:action,p_grupo:data?.id||null,...extra});if(e)throw e;if(action==='grupos'){Q(d);D(null);}else if(action!=='codigo'&&action!=='vincular'){D(d);G(d.agenda||[]);if(action==='criar'||action==='listar'||action==='zerar'){P('');M(null);N('');T('');}}return d;}catch(e:any){E(e.message||'Erro');return null;}finally{B(false);}};
const reveal=async()=>{B(true);E('');R(null);try{
 const personal=manualCode.trim();
 if(!/^[A-F0-9]{24}$/.test(normalizePersonal(personal)))throw new Error('Informe o código pessoal completo, recebido quando você aceitou o convite.');
 const hash=await codeHash(personal);
 const {data:d,error:e}=await supabase.rpc('fda_amigo_resultado_por_codigo',{p_codigo_hash:hash});
 if(e)throw e;
 let amigo:string;
 try{amigo=await decryptPersonal(d,personal);}
 catch{throw new Error('Não foi possível abrir o resultado. Confira seu código pessoal salvo no WhatsApp.');}
 R({...d,amigo});
 const {error:ackError}=await supabase.rpc('fda_amigo_confirmar_codigo',{p_codigo_hash:hash});
 if(ackError)console.warn('Não foi possível atualizar a confirmação de visualização');
 }catch(e:any){E(e.message||'Código inválido ou sorteio indisponível.');}
 finally{B(false);}
};
const revealLink=async()=>{B(true);E('');R(null);try{
 const {data:d,error:e}=await supabase.rpc('fda_amigo_revelar_cifrado',{p_codigo:linkSorteio,p_navegador:browserKey()});
 if(e)throw e;
 const personal=localStorage.getItem('fda_amigo_codigo_pessoal_'+d.id)||'';
 if(!personal)throw new Error('O código pessoal não está salvo neste navegador. Abra o link no mesmo navegador em que aceitou o convite ou consulte pelo seu código pessoal.');
 let amigo:string;
 try{amigo=await decryptPersonal(d,personal);}catch{throw new Error('Não foi possível abrir seu resultado com o código salvo. Confira seu código pessoal.');}
 const {error:ackError}=await supabase.rpc('fda_amigo_confirmar_revelacao',{p_codigo:linkSorteio,p_navegador:browserKey()});
 if(ackError)throw ackError;
 R({...d,amigo});
 }catch(e:any){const msg=e?.message||'Não foi possível abrir o resultado.';
 E(/navegador não autorizado/i.test(msg)?'Abra o link no mesmo navegador em que aceitou o convite. Se preferir, use a consulta manual com seu código pessoal.':msg);
 }finally{B(false);}
};
const consult=async()=>{B(true);E('');SCR(null);try{const {data:d,error:e}=await supabase.rpc('fda_amigo_consultar_cifrado',{p_secret:secret,p_codigo_hash:await codeHash(consultCode)});if(e)throw e;const amigo=await decryptPersonal(d,consultCode);SCR({...d,amigo});}catch(e:any){E(e.message||'Não foi possível consultar.');}finally{B(false);}};
const btn='rounded-xl bg-[#0D6B8C] text-white px-4 py-3 font-bold disabled:opacity-40';const field='w-full border rounded-xl p-3 text-[#061B30] bg-white';
const draw=async(mode:string)=>{if(confirm('Realizar sorteio? Todos os participantes devem ter aceitado o convite e guardado o código pessoal.'))await run(mode,{p_confirmacao:'unico'});};
const reenviarCodigo=(p:any)=>{
 const url=location.origin+location.pathname+'?amigo=recuperar&participante='+encodeURIComponent(p.id);
 const mensagem='Olá, '+p.nome+'! 🎁\n\nVocê pode recuperar seu código pessoal do Amigo Secreto de '+data.nome+' pelo link abaixo:\n'+url+
 '\n\nAbra no MESMO NAVEGADOR em que aceitou o convite. Se o código estiver salvo, ele aparecerá e você poderá enviá-lo para seu próprio WhatsApp.\n\n'+
 'Se não aparecer, procure no seu WhatsApp a mensagem com o código que você guardou quando aceitou. Por segurança, o organizador não consegue ver ou gerar o mesmo código novamente.';
 const wa='https://wa.me/'+p.telefone+'?text='+encodeURIComponent(mensagem);
 M({id:p.id,href:wa,invite:true});
 window.open(wa,'_blank','noopener,noreferrer');
};
const generate=async()=>{const p=data?.participantes?.find((x:any)=>x.id===selected);
 if(!p)return;
 if(p.visualizado&&data.acesso==='unico'){E('Este participante já visualizou o resultado. O link é de uso único; ele pode consultar com o próprio código pessoal.');return;}
 if(p.enviado&&!confirm('Gerar novo link invalida o anterior, se ainda não foi utilizado. Continuar?'))return;
 const d=await run('codigo',{p_id:p.id});
 if(!d?.codigo)return;
 const url=location.origin+location.pathname+'?amigo='+d.codigo;
 M({id:p.id,href:'https://wa.me/'+p.telefone+'?text='+encodeURIComponent(
 'Olá, '+p.nome+'! 🎁\n\n'+(data.modo==='teste'?'⚠️ SORTEIO DE TESTE - '+data.nome+'\n\n':'')+
 'Chegou a hora de descobrir quem você tirou no Amigo Secreto de '+data.nome+'!\n\n'+
 '🎁 Toque neste link para revelar seu amigo secreto:\n'+url+'\n\n'+
 'Abra no mesmo navegador em que aceitou o convite. Seu código pessoal salvo será usado automaticamente, sem precisar digitar.\n\n'+
 '🤫 Guarde o segredo!'),invite:false});
};
return <main className="min-h-screen bg-[#F4F5F7] text-[#061B30] p-4"><section className="max-w-xl mx-auto space-y-4"><button onClick={close} className="font-bold">← Voltar</button><h1 className="text-3xl font-black">🎁 Amigo Secreto</h1><div className="flex gap-2"><button className={btn} onClick={()=>{A(false);D(null);Q(null);S('');M(null);E('');}}>Participante</button><button className={btn} onClick={()=>{A(true);R(null);E('');}}>ADM</button></div>{error&&<p role="alert" className="text-red-700">{error}</p>}{!adm&&convite?<div className="bg-white rounded-xl p-5 space-y-3"><h2 className="text-xl font-bold">🎁 Convite para o Amigo Secreto</h2><p role="status">{linked?'🎉 Participação confirmada! Você está participando do Amigo Secreto. Guarde seu código pessoal. Ele será necessário se quiser autorizar uma consulta do resultado.':declined?'Sua resposta foi registrada. Você não participará deste sorteio. Se mudar de ideia, solicite um novo convite ao organizador.':inviteValid===null?'Verificando seu convite...':!inviteValid?'Este link é inválido ou já foi utilizado. Solicite um novo link ao organizador.':'Você deseja participar do Amigo Secreto?'}</p>{linked&&personalCode&&<div className="rounded-xl bg-sky-50 p-4 space-y-2"><p className="font-bold">🔐 Seu código pessoal (guarde em local seguro):</p><p className="font-mono text-lg font-bold break-all">{personalCode}</p>{acceptedPhone&&<a className={btn+' block text-center'} href={'https://wa.me/'+acceptedPhone+'?text='+encodeURIComponent('🔐 Meu código pessoal do Amigo Secreto:\n'+personalCode+'\n\nGuarde esta mensagem em segurança. Este código deixa de funcionar se o sorteio for zerado.')} target="_blank" rel="noopener noreferrer">📲 Salvar no meu WhatsApp</a>}<p className="text-sm">O WhatsApp abrirá uma conversa com seu próprio número cadastrado. Toque em <strong>Enviar</strong> para guardar a mensagem. Depois, digite este código no card Participante para descobrir seu amigo secreto, sem precisar de link de resultado ou do mesmo navegador. O código será invalidado se o sorteio for zerado.</p></div>}{inviteValid===true&&!linked&&!declined&&<div className="space-y-2"><button className={btn+' w-full'} disabled={busy} onClick={bind}>Sim, quero participar</button><button className="w-full rounded-xl border px-4 py-3 font-bold" disabled={busy} onClick={decline}>Não quero participar</button></div>}</div>:!adm&&recuperar?<div className="bg-white rounded-2xl p-5 space-y-4">
  <h2 className="text-xl font-bold">🔐 Recuperar meu código pessoal</h2>
  {recoveryStatus==='consultando'?<p>Conferindo o código que ficou salvo neste navegador...</p>:recoveryStatus==='disponivel'&&recoveryData?<div className="space-y-3">
    <p><strong>{recoveryData.nome}</strong>, encontramos seu código pessoal válido neste navegador.</p>
    <div className="rounded-xl bg-sky-50 p-4 space-y-2">
      <p className="text-sm font-bold">Seu código pessoal:</p>
      <p className="font-mono font-black text-xl break-all">{recoveryData.codigo}</p>
      <a className={btn+' block text-center'} href={'https://wa.me/'+recoveryData.telefone+'?text='+encodeURIComponent('🔐 Meu código pessoal do Amigo Secreto de '+recoveryData.grupo+':\n'+recoveryData.codigo+'\n\nGuarde esta mensagem para consultar seu resultado no site.')} target="_blank" rel="noopener noreferrer">📲 Salvar no meu WhatsApp</a>
      <button className="rounded-xl border px-4 py-3 font-bold w-full" onClick={()=>navigator.clipboard?.writeText(recoveryData.codigo)}>Copiar meu código</button>
    </div>
    <p className="text-sm text-gray-600">Depois é só voltar ao card Participante e informar esse código para ver o resultado. Seu código permanece exclusivo.</p>
  </div>:<div className="space-y-3">
    <p>Não encontramos um código pessoal válido salvo neste navegador.</p>
    <p className="text-sm text-gray-600">Abra este link no navegador original em que aceitou o convite ou procure no seu próprio WhatsApp a mensagem com o código pessoal. Por segurança, o organizador não consegue recuperar ou gerar novamente esse mesmo código.</p>
    <p className="text-sm text-gray-600">Se você perdeu o código e os dados do navegador original, não é possível recuperar o resultado criptografado individualmente sem a chave antiga.</p>
  </div>}
  <button className="rounded-xl border px-4 py-3 font-bold" onClick={()=>{history.replaceState(null,'',location.pathname);C('');RS('indisponivel');RD(null);}}>Voltar para consulta</button>
</div>:!adm&&linkSorteio?<div className="bg-white rounded-2xl p-5 space-y-4">
  <h2 className="text-xl font-bold">🎁 Seu amigo secreto</h2>
  <p>Seu link individual de sorteio foi identificado. Toque no botão para descobrir quem você tirou, sem digitar código.</p>
  <p className="text-xs text-gray-600">Para manter a surpresa, use o navegador em que você aceitou participar. O link pode ser usado apenas uma vez.</p>
  <button className={btn+' w-full'} type="button" disabled={busy||!!result} onClick={revealLink}>{busy?'Abrindo seu resultado...':result?'Resultado revelado':'🎁 Revelar meu amigo secreto'}</button>
  {result&&<div className="bg-emerald-50 rounded-xl p-5 space-y-2" role="status">
    <p>Grupo: <strong>{result.grupo}</strong></p><p className="text-xs font-bold">{result.modo==='teste'?'SORTEIO DE TESTE':'SORTEIO OFICIAL'}</p>
    <p><strong>{result.nome}</strong>, você tirou:</p><h2 className="text-3xl font-black text-emerald-800">{result.amigo}</h2>
    <p>🤫 Guarde o segredo!</p></div>}
  {!result&&<button className="w-full rounded-xl border px-4 py-3 font-bold" type="button" onClick={()=>{history.replaceState(null,'',location.pathname);C('');E('');}}>Consultar com meu código pessoal</button>}
</div>:!adm?<div className="bg-white rounded-2xl p-5 space-y-4">
  <h2 className="text-xl font-bold">🎁 Descubra seu amigo secreto</h2>
  <p>Digite o seu <strong>código pessoal</strong>, aquele que apareceu quando você aceitou participar e pôde salvar no WhatsApp.</p>
  <form className="space-y-3" onSubmit={e=>{e.preventDefault();reveal();}}>
    <label className="block text-sm font-bold" htmlFor="codigo-amigo-secreto">Meu código pessoal</label>
    <input id="codigo-amigo-secreto" className={field} value={manualCode} onChange={e=>{SMC(e.target.value.toUpperCase());R(null);E('');}} placeholder="Ex.: A1B2-C3D4-E5F6..." autoCapitalize="characters" autoComplete="off" spellCheck={false} inputMode="text" required />
    <p className="text-xs text-gray-600">Você pode consultar em qualquer navegador. Somente quem tem seu código pode abrir o resultado. Não compartilhe com outras pessoas.</p>
    <button className={btn+' w-full'} type="submit" disabled={busy||!(/^[A-F0-9]{24}$/.test(normalizePersonal(manualCode)))}>{busy?'Consultando...':'Revelar meu amigo secreto'}</button>
  </form>
  {result&&<div className="bg-emerald-50 rounded-xl p-5 space-y-2" role="status"><p>Grupo: <strong>{result.grupo}</strong></p><p className="text-xs font-bold">{result.modo==='teste'?'SORTEIO DE TESTE':'SORTEIO OFICIAL'}</p><p><strong>{result.nome}</strong>, você tirou:</p><h2 className="text-3xl font-black text-emerald-800">{result.amigo}</h2><p>🤫 Guarde o segredo!</p></div>}
 </div>:!groups?<div className="space-y-3"><input className={field} type="password" placeholder="Chave ADM exclusiva" value={secret} onChange={e=>S(e.target.value)}/><button className={btn} disabled={busy||!secret} onClick={()=>run('grupos')}>Entrar</button></div>:!data?<div className="space-y-3"><h2 className="text-xl font-black">Selecione o grupo</h2>{groups.map(g=><button key={g.id} className={btn+' w-full'} disabled={busy} onClick={()=>{ABA('participantes');M(null);run('listar',{p_grupo:g.id});}}>{g.nome} - {g.modo==='pendente'?'Não sorteado':g.modo==='teste'?'Sorteio teste':'Sorteio oficial'}</button>)}<button className={btn} disabled={busy} onClick={()=>{const n=prompt('Nome do novo grupo');if(n?.trim())run('criar',{p_nome:n.trim()});}}>+ Criar grupo</button></div>:<div className="space-y-4"><button className={btn} disabled={busy} onClick={()=>{ABA('participantes');M(null);run('grupos');}}>Trocar grupo</button><h2 className="text-2xl font-black">Grupo: {data.nome}</h2><p className="font-bold">{data.participantes.length} participantes • {data.modo} • {data.acesso==='unico'?'WhatsApp de uso único':'Link direto'}</p><div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="tablist" aria-label="Seções da administração">
{([{id:'participantes',nome:'👥 Pessoas'},{id:'sorteio',nome:'🎲 Sorteio'},{id:'envios',nome:'📲 WhatsApp'},{id:'consulta',nome:'🔐 Consulta'}] as const).map(t=>
<button key={t.id} type="button" role="tab" aria-selected={abaAdmin===t.id} onClick={()=>{ABA(t.id);E('');M(null);}} className={'rounded-2xl px-3 py-4 text-sm font-bold transition-colors '+(abaAdmin===t.id?'bg-[#0D6B8C] text-white shadow':'bg-white text-[#061B30] border border-gray-200')}>{t.nome}</button>)}
</div>{abaAdmin==='sorteio'&&<div className="bg-white rounded-2xl p-4 space-y-4">
<h3 className="text-lg font-black">🎲 Gerenciar sorteio</h3>
{data.modo==='pendente'?<p className="text-sm text-gray-600">Confira as confirmações na aba Pessoas antes de sortear. Os participantes precisam ter aceitado o convite e recebido o código pessoal.</p>:<p className="text-sm text-gray-600">O sorteio deste grupo já foi realizado. Os pares continuam protegidos e não aparecem para o ADM.</p>}
<div className="flex flex-wrap gap-2">{data.modo==='pendente'&&<><button className={btn} disabled={busy} onClick={()=>draw('teste')}>Sortear teste</button><button className={btn} disabled={busy} onClick={()=>draw('oficial')}>Sortear oficial</button></>}{data.modo==='teste'&&<button className={btn} disabled={busy} onClick={()=>{if(confirm('Zerar resultados, códigos pessoais e vínculos deste grupo '+data.nome+'?')){M(null);run('zerar');}}}>Zerar teste</button>}{data.modo==='oficial'&&<button className="rounded-xl bg-red-700 text-white px-4 py-3 font-bold disabled:opacity-40" disabled={busy} onClick={async()=>{if(!confirm('Zerar sorteio oficial do grupo '+data.nome+'? Todos os resultados, códigos pessoais e vínculos deste grupo serão invalidados. Os participantes cadastrados serão preservados.'))return;const confirmation=prompt('Digite ZERAR OFICIAL para confirmar');if(confirmation!=='ZERAR OFICIAL')return;B(true);E('');try{await run('zerar',{p_confirmacao:confirmation});}catch(e:any){E(e.message);}finally{B(false);}}}>Zerar sorteio oficial</button>}<button className={btn} disabled={busy} onClick={()=>run('listar')}>Atualizar</button></div>
<p className="text-xs text-gray-500">Zerar apaga os resultados e os códigos do grupo, mas mantém os participantes cadastrados.</p>
</div>}
{abaAdmin==='participantes'&&data.modo==='pendente'&&<div className="bg-white rounded-2xl p-4 space-y-3"><label className="block font-bold">Selecionar participante cadastrado</label><select className={field} value={agenda.find((p:any)=>p.nome===nome&&p.telefone===tel)?.telefone||""} onChange={e=>{const p=agenda.find((x:any)=>x.telefone===e.target.value);N(p?.nome||"");T(p?.telefone||"");}}><option value="">Selecione um nome ou cadastre outro</option>{agenda.map((p:any)=><option key={p.telefone} value={p.telefone}>{p.nome}</option>)}</select><input className={field} placeholder="Nome de novo participante" value={nome} onChange={e=>N(e.target.value)}/><input className={field} placeholder="Telefone com 55 e DDD" value={tel} onChange={e=>T(e.target.value)}/><button className={btn} disabled={busy||!nome||!tel||data.participantes.some((p:any)=>p.telefone===tel.replace(/\D/g,""))} onClick={async()=>{if(await run('adicionar',{p_nome:nome,p_telefone:tel.replace(/\D/g,'')})){N('');T('');}}}>Adicionar participante</button></div>}{abaAdmin==='envios'&&<div className="bg-white rounded-2xl p-4 space-y-3"><h2 className="text-xl font-black">📲 Enviar link do sorteio</h2>{data.modo==='pendente'?<p>Realize o sorteio primeiro. Os participantes deverão guardar o código pessoal recebido no aceite.</p>:<p>Gere o link individual para abrir o resultado com um toque, usando o navegador em que o participante aceitou o convite. O ADM não vê quem foi sorteado. Para recuperar o código pessoal salvo, use <strong>📲 Reenviar código</strong>.</p>}<select className={field} value={selected} onChange={e=>{P(e.target.value);M(null);}}><option value="">Selecione participante</option>{data.participantes.map((p:any)=><option key={p.id} value={p.id}>{p.nome}</option>)}</select><input className={field} aria-label="Telefone do participante" placeholder="Telefone preenchido automaticamente" readOnly value={data.participantes.find((p:any)=>p.id===selected)?.telefone||""}/><button className={btn} disabled={busy||!selected||data.modo==='pendente'||(data.acesso==='unico'&&data.participantes.find((p:any)=>p.id===selected)?.visualizado)} onClick={generate}>Gerar link do sorteio</button>
{data.modo!=='pendente'&&<button className="w-full rounded-xl border border-sky-200 p-3 text-[#0D6B8C] font-bold disabled:opacity-40" disabled={busy||!selected} onClick={()=>{const p=data.participantes.find((x:any)=>x.id===selected);if(p)reenviarCodigo(p);}}>🔐 Reenviar código pessoal</button>}
<p className="text-xs text-gray-600">O link revela o resultado no navegador vinculado. Se a pessoa perdeu o código, “Reenviar código pessoal” envia as instruções de recuperação, sem expor o código ao ADM.</p>{message&&<div className="space-y-3"><a className={btn+' block text-center'} href={message.href} target="_blank" rel="noreferrer">Abrir WhatsApp</a>{!message.invite&&<button className={btn} disabled={busy} onClick={async()=>{B(true);E('');try{const {error:e}=await supabase.rpc('fda_amigo_marcar_instrucao_enviada',{p_secret:secret,p_grupo:data.id,p_id:message.id});if(e)throw e;M(null);await run('listar');}catch(e:any){E(e.message||'Não foi possível confirmar o envio.');}finally{B(false);}}}>Confirmar que enviei</button>}</div>}</div>}{abaAdmin==='consulta'&&data.modo==='pendente'&&<div className="bg-white rounded-2xl p-4"><h3 className="font-black">🔐 Consulta dos resultados</h3><p className="mt-2 text-sm text-gray-600">Esta opção ficará disponível após o sorteio.</p></div>}
{abaAdmin==='consulta'&&data.modo!=='pendente'&&<div className="bg-white rounded-2xl p-4 space-y-3"><h2 className="text-xl font-black">🔒 Consulta autorizada pelo participante</h2><p className="text-sm">Você só poderá ver um resultado se o participante fornecer o código pessoal dele.</p><input className={field} value={consultCode} onChange={e=>{SCC(e.target.value);SCR(null);}} placeholder="Código pessoal fornecido pelo participante"/><button className={btn} disabled={busy||!consultCode} onClick={consult}>Consultar com autorização</button>{consultResult&&<div className="rounded-xl p-3 bg-sky-50"><p>{consultResult.nome} ({consultResult.grupo}) tirou:</p><strong className="text-2xl">{consultResult.amigo}</strong></div>}</div>}{abaAdmin==='participantes'&&<div className="bg-white rounded-2xl p-4 space-y-2">
<div className="flex justify-between items-center gap-3"><h3 className="text-lg font-black">👥 Participantes</h3><span className="text-xs font-bold text-gray-500">{data.participantes.length} pessoas</span></div>
{data.participantes.map((p:any)=><div key={p.id} className="border-b py-2"><div className="flex justify-between items-center"><strong>{p.nome}</strong>{data.modo==="pendente"&&<button className="text-red-700 font-bold px-3 py-2" disabled={busy} onClick={async()=>{if(!confirm("Remover "+p.nome+" do sorteio? O contato será preservado."))return;B(true);E("");try{await run('remover',{p_id:p.id});if(selected===p.id){P("");M(null);}}catch(e:any){E(e.message);}finally{B(false);}}}>🗑 Remover</button>}</div><p className="text-xs">{p.vinculado?'Participação confirmada':p.convite_recusado?'Convite recusado':'Aguardando resposta ao convite'}</p><button className={btn} disabled={busy||data.modo!=='pendente'} onClick={async()=>{const d=await run('vincular',{p_id:p.id});if(d){await run('listar');const whatsapp='https://wa.me/'+p.telefone+'?text='+encodeURIComponent('Olá, '+p.nome+'! 🎁 Você foi convidado para participar do Amigo Secreto! Clique no link para responder se deseja participar:\n'+location.origin+location.pathname+'?amigo=v-'+d.codigo);M({id:p.id,href:whatsapp,invite:true});location.assign(whatsapp);}}}><span aria-hidden="true">✉️</span> <span className="sr-only">{p.vinculado?'Refazer vínculo e enviar convite':'Gerar e enviar convite'}</span></button><button className="rounded-xl border border-red-300 text-red-700 px-3 py-2 font-bold disabled:opacity-40" title="Quebrar vínculo sem enviar convite" aria-label={'Quebrar vínculo de '+p.nome+' sem enviar convite'} disabled={busy||data.modo!=='pendente'||(!p.vinculado&&!p.convite_recusado)} onClick={async()=>{if(!confirm('Quebrar o vínculo de '+p.nome+'? O navegador atual e o convite pendente serão invalidados. Nenhuma mensagem será enviada e o sorteio não será alterado.'))return;await run('desvincular',{p_id:p.id});}}>🔓</button><p className="text-xs">{p.enviado?'Envio confirmado':'Não enviado'} • {p.visualizado?'Visualizado':'Não visualizado'}</p></div>)}</div>}</div>}</section></main>;
}