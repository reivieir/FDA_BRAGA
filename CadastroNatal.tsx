import React,{useState} from 'react';

type Registro={id:string;nome:string;rg:string;placa:string|null;criado_em:string};
type Props={supabase:any;close:()=>void};
const cssInput='w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-[#061B30] outline-none focus:border-[#0D6B8C] focus:ring-2 focus:ring-sky-100';
const cssButton='rounded-xl bg-[#0D6B8C] px-4 py-3 font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed';

const safeCell=(value:any)=>{
  const plain=String(value??'');
  const safe=/^[\s]*[=+\-@\t\r]/.test(plain)?"'"+plain:plain;
  return '"'+safe.replace(/"/g,'""')+'"';
};

export default function CadastroNatal({supabase,close}:Props){
  const [aba,ABA]=useState<'cadastro'|'adm'>('cadastro');
  const [nome,N]=useState('');
  const [rg,RG]=useState('');
  const [placa,PL]=useState('');
  const [consentiu,CON]=useState(false);
  const [senha,S]=useState('');
  const [registros,R]=useState<Registro[]|null>(null);
  const [ocupado,B]=useState(false);
  const [erro,E]=useState('');
  const [sucesso,OK]=useState('');

  const salvar=async(e:React.FormEvent)=>{
    e.preventDefault();E('');OK('');
    if(!consentiu){E('Confirme a autorização para uso dos dados no controle de acesso à chácara.');return;}
    B(true);
    try{
      const {data,error}=await supabase.rpc('fda_natal_cadastrar',{
        p_nome:nome.trim(),
        p_rg:rg.trim(),
        p_placa:placa.trim()||null,
        p_consentimento:consentiu
      });
      if(error)throw error;
      if(!data?.ok)throw new Error('Não foi possível confirmar o cadastro.');
      N('');RG('');PL('');CON(false);
      OK('Cadastro realizado! Seus dados foram registrados para o acesso à chácara no Natal.');
    }catch(err:any){E(err.message||'Erro ao salvar. Tente novamente.');}
    finally{B(false);}
  };
  const listar=async()=>{
    E('');OK('');B(true);
    try{
      const {data,error}=await supabase.rpc('fda_natal_listar',{p_senha:senha});
      if(error)throw error;
      if(!Array.isArray(data))throw new Error('Formato inesperado ao consultar os cadastros.');
      R(data as Registro[]);
    }catch(err:any){R(null);E(err.message||'Senha inválida ou erro na consulta.');}
    finally{B(false);}
  };
  const remover=async(p:Registro)=>{
    if(!window.confirm('Excluir o cadastro de '+p.nome+'? Será necessário cadastrar novamente para voltar à lista.'))return;
    E('');OK('');B(true);
    try{
      const {error}=await supabase.rpc('fda_natal_excluir',{p_senha:senha,p_id:p.id});
      if(error)throw error;
      const {data,error:erroLista}=await supabase.rpc('fda_natal_listar',{p_senha:senha});
      if(erroLista)throw erroLista;
      R(Array.isArray(data)?data:[]);
      OK('Cadastro excluído.');
    }catch(err:any){E(err.message||'Não foi possível excluir.');}
    finally{B(false);}
  };
  const exportar=()=>{
    if(!registros)return;
    const cabecalho='sep=;\r\nNome;RG;Placa do carro;Data do cadastro\r\n';
    const linhas=registros.map(p=>{
      const data=p.criado_em?new Date(p.criado_em).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'';
      return [p.nome,p.rg,p.placa||'',data].map(safeCell).join(';');
    }).join('\r\n');
    const arquivo=new Blob(['\uFEFF'+cabecalho+linhas+'\r\n'],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(arquivo);
    const a=document.createElement('a');a.href=url;a.download='Cadastro_Natal_2026.csv';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const compartilhar=()=>{
    const url=location.origin+location.pathname+'?natal=1';
    navigator.clipboard?.writeText(url).then(()=>OK('Link do formulário copiado!')).catch(()=>{OK('Link: '+url);});
  };
  return <main className="min-h-screen bg-[#F4F5F7] p-4 text-[#061B30]">
    <section className="max-w-xl mx-auto space-y-4 pb-12">
      <button type="button" onClick={close} className="font-bold text-[#0D6B8C]">← Voltar ao início</button>
      <div className="rounded-3xl bg-[#061B30] text-white px-6 py-6 shadow">
        <p className="text-xs uppercase font-black tracking-widest text-[#CBAA61]">Família FDA</p>
        <h1 className="text-3xl font-black mt-2">🎄 Cadastro para Natal</h1>
        <p className="mt-2 text-sm text-white/80">Identificação dos convidados para entrada na chácara.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={()=>{ABA('cadastro');E('');OK('');}} className={'rounded-xl p-3 font-bold '+(aba==='cadastro'?'bg-[#0D6B8C] text-white':'bg-white text-[#061B30] border')}>📝 Cadastrar</button>
        <button type="button" onClick={()=>{ABA('adm');E('');OK('');}} className={'rounded-xl p-3 font-bold '+(aba==='adm'?'bg-[#0D6B8C] text-white':'bg-white text-[#061B30] border')}>🔒 ADM / Exportar</button>
      </div>
      {erro&&<p role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{erro}</p>}
      {sucesso&&<p role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{sucesso}</p>}
      {aba==='cadastro'?<div className="rounded-3xl bg-white p-5 space-y-4 shadow-sm">
        <h2 className="text-xl font-black">Dados do convidado</h2>
        <p className="text-sm text-gray-500">Preencha um cadastro por pessoa. O RG é obrigatório; a placa só precisa ser informada se houver veículo.</p>
        <form className="space-y-4" onSubmit={salvar}>
          <div className="space-y-1"><label htmlFor="natal-nome" className="block text-sm font-bold">Nome completo *</label>
            <input id="natal-nome" className={cssInput} value={nome} onChange={e=>N(e.target.value)} maxLength={120} placeholder="Nome completo" autoComplete="name" required/>
          </div>
          <div className="space-y-1"><label htmlFor="natal-rg" className="block text-sm font-bold">RG *</label>
            <input id="natal-rg" className={cssInput} value={rg} onChange={e=>RG(e.target.value)} maxLength={22} autoComplete="off" placeholder="Informe seu RG" required/>
          </div>
          <div className="space-y-1"><label htmlFor="natal-placa" className="block text-sm font-bold">Placa do carro (opcional)</label>
            <input id="natal-placa" className={cssInput} value={placa} onChange={e=>PL(e.target.value.toUpperCase())} maxLength={9} autoCapitalize="characters" autoComplete="off" placeholder="Ex.: ABC1D23"/>
          </div>
          <label className="flex items-start gap-3 rounded-2xl bg-[#F4F5F7] p-3 text-sm text-gray-700">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#0D6B8C]" checked={consentiu} onChange={e=>CON(e.target.checked)} required/>
            <span>Autorizo o uso do meu nome, RG e placa (se informada) exclusivamente para a lista de acesso ao Natal na chácara, incluindo o compartilhamento com o responsável pelo local.</span>
          </label>
          <button className={cssButton+' w-full'} type="submit" disabled={ocupado||!consentiu}>{ocupado?'Salvando...':'Salvar meu cadastro'}</button>
        </form>
        <button type="button" className="w-full rounded-xl border px-4 py-3 font-bold text-[#0D6B8C]" onClick={compartilhar}>🔗 Copiar link para convidados</button>
        <p className="text-xs text-gray-500">Os dados não aparecem publicamente. Somente o organizador com a senha de exportação pode consultar a lista.</p>
      </div>:<div className="rounded-3xl bg-white p-5 space-y-4 shadow-sm">
        <h2 className="text-xl font-black">🔒 Lista de acesso à chácara</h2>
        <p className="text-sm text-gray-500">Área reservada ao organizador. Utilize a senha específica do Cadastro para Natal.</p>
        <label className="block text-sm font-bold" htmlFor="natal-senha">Senha ADM de Natal</label>
        <input id="natal-senha" type="password" className={cssInput} value={senha} onChange={e=>{S(e.target.value);R(null);}} placeholder="Senha de exportação" autoComplete="off"/>
        <button className={cssButton+' w-full'} type="button" disabled={ocupado||!senha} onClick={listar}>{ocupado?'Consultando...':'Ver cadastros'}</button>
        {registros&&<div className="space-y-3">
          <div className="flex items-center justify-between gap-2"><h3 className="font-black">Cadastros: {registros.length}</h3><button className="rounded-xl bg-[#CBAA61] px-3 py-2 text-sm font-black text-[#061B30]" type="button" onClick={exportar}>⬇ Exportar Excel (CSV)</button></div>
          <p className="text-xs text-gray-500">Arquivo com nome, RG, placa e data para envio ao dono da chácara.</p>
          {registros.length===0?<p className="rounded-xl bg-gray-50 p-3 text-sm">Ainda não há convidados cadastrados.</p>:registros.map(p=><div className="rounded-2xl border border-gray-100 bg-gray-50 p-3 space-y-1" key={p.id}>
            <div className="flex items-start justify-between gap-2">
              <strong className="break-words">{p.nome}</strong>
              <button type="button" disabled={ocupado} onClick={()=>remover(p)} className="text-xs font-bold text-red-700 disabled:opacity-40">Excluir</button>
            </div>
            <p className="text-sm">RG: <span className="font-medium">{p.rg}</span></p>
            <p className="text-sm">Placa: <span className="font-medium">{p.placa||'Sem veículo informado'}</span></p>
          </div>)}
          <p className="text-xs text-gray-500">Compartilhe o arquivo apenas com o responsável pelo acesso à chácara e exclua os registros quando não forem mais necessários.</p>
        </div>}
      </div>}
    </section>
  </main>;
}
