import React,{useEffect,useState} from 'react';

type Pessoa={id:number;nome:string;pago_centavos:number};
type ChoppData={litros:number;preco_litro_centavos:number;adiantamento_fornecedor_centavos:number;participantes:Pessoa[];total_pago_centavos:number};
type Props={supabase:any;close:()=>void;onPayment:(cents:number)=>void};
const dinheiro=(centavos:number)=> (centavos/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export default function Chopp({supabase,close,onPayment}:Props){
  const [dados,D]=useState<ChoppData|null>(null);
  const [erro,E]=useState('');
  const [carregando,L]=useState(true);
  const [admin,A]=useState(false);
  const [senha,S]=useState('');
  const [participante,P]=useState('');
  const [valor,V]=useState('');
  const [salvando,B]=useState(false);
  const [sucesso,OK]=useState('');
  const btn='rounded-xl bg-[#0D6B8C] px-4 py-3 text-white font-bold disabled:opacity-40';
  const field='w-full rounded-xl border border-gray-200 bg-white p-3 text-[#061B30]';
  useEffect(()=>{let ativo=true;(async()=>{
    const {data,error}=await supabase.rpc('fda_chopp_consultar');
    if(!ativo)return;
    if(error) E(error.message||'Não foi possível consultar os pagamentos.');
    else {D(data);onPayment(Number(data?.total_pago_centavos||0));}
    L(false);
  })();return()=>{ativo=false;};},[supabase]);
  const total=dados?dados.litros*dados.preco_litro_centavos:207000;
  const adto=dados?.adiantamento_fornecedor_centavos||45000;
  const pago=dados?.total_pago_centavos||0;
  const pagar=async(e:React.FormEvent)=>{
    e.preventDefault();E('');OK('');
    if(!participante){E('Selecione quem fez o pagamento.');return;}
    const normalized=valor.trim().replace(/\s/g,'').replace(/\./g,'').replace(',','.');
    if(!/^\d+(\.\d{1,2})?$/.test(normalized)){E('Informe o valor em reais, como 100,00.');return;}
    const cents=Math.round(Number(normalized)*100);
    if(!Number.isSafeInteger(cents)||cents<=0||cents>total){E('O valor informado não é válido.');return;}
    if(!senha){E('Informe a senha ADM para registrar o pagamento.');return;}
    B(true);
    const {data,error}=await supabase.rpc('fda_chopp_registrar',{p_senha:senha,p_participante_id:Number(participante),p_valor_centavos:cents});
    B(false);
    if(error){E(error.message||'Não foi possível salvar.');return;}
    D(data);onPayment(Number(data?.total_pago_centavos||0));V('');
    const nome=data.participantes.find((p:Pessoa)=>p.id===Number(participante))?.nome||'Participante';
    OK('Pagamento de '+dinheiro(cents)+' registrado para '+nome+'.');
  };
  return <main className="min-h-screen bg-[#F4F5F7] p-4 text-[#061B30]">
    <section className="mx-auto max-w-xl space-y-4">
      <button className="font-bold text-[#0D6B8C]" onClick={close}>← Voltar ao início</button>
      <div className="rounded-3xl bg-[#061B30] p-6 text-white shadow-lg">
        <div className="flex justify-between items-center gap-2"><h1 className="text-3xl font-black">🍺 Chopp</h1><span className="rounded-full bg-white/10 px-3 py-2 text-xs font-bold">{dados?.participantes.length||8} participantes</span></div>
        <p className="mt-3 text-sm text-white/75">180 litros · R$ 11,50 por litro</p>
        <p className="mt-2 text-4xl font-black">{dinheiro(total)}</p>
        <p className="text-xs text-white/70">Valor total do chopp</p>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/75">Adiantamento ao fornecedor</p><p className="mt-1 text-lg font-black">{dinheiro(adto)}</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/75">Restante ao fornecedor</p><p className="mt-1 text-lg font-black">{dinheiro(total-adto)}</p></div>
          <div className="rounded-2xl bg-emerald-700/40 p-3"><p className="text-xs text-white/75">Recebido dos membros</p><p className="mt-1 text-lg font-black">{dinheiro(pago)}</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/75">Falta arrecadar</p><p className="mt-1 text-lg font-black">{dinheiro(Math.max(0,total-pago))}</p></div>
        </div>
        <p className="mt-3 text-xs text-white/60">O adiantamento de R$ 450,00 é separado dos pagamentos dos participantes e não foi lançado como arrecadação.</p>
      </div>
      {erro&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700">{erro}</p>}
      {sucesso&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">{sucesso}</p>}
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-xl font-black">Pagamentos por participante</h2>
        {carregando?<p>Carregando pagamentos...</p>:dados?.participantes.map(p=><div className="flex justify-between gap-4 border-b border-gray-100 py-3" key={p.id}>
          <span className="font-semibold">{p.nome}</span>
          <span className={'font-bold tabular-nums '+(p.pago_centavos?'text-emerald-700':'text-gray-400')}>{dinheiro(p.pago_centavos)}</span>
        </div>)}
        <p className="mt-4 text-sm text-gray-500">É possível registrar mais de um pagamento para a mesma pessoa. Os valores são somados automaticamente.</p>
      </div>
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div><h2 className="font-black text-xl">🔒 Lançar pagamento</h2><p className="text-sm text-gray-500">Acesso exclusivo do ADM</p></div>
          <button className="rounded-xl border px-3 py-2 font-bold" onClick={()=>{A(!admin);S('');E('');}}>{admin?'Fechar':'Modo ADM'}</button>
        </div>
        {admin&&<form className="mt-4 space-y-3" onSubmit={pagar}>
          <label className="block text-sm font-bold">Quem pagou?</label>
          <select className={field} required value={participante} onChange={e=>P(e.target.value)}>
            <option value="">Selecione o participante</option>
            {(dados?.participantes||[]).map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          <label className="block text-sm font-bold">Quanto pagou? (R$)</label>
          <input className={field} value={valor} onChange={e=>V(e.target.value)} inputMode="decimal" placeholder="Ex.: 100,00" required/>
          <label className="block text-sm font-bold">Senha ADM do site</label>
          <input className={field} type="password" autoComplete="off" value={senha} onChange={e=>S(e.target.value)} placeholder="Senha ADM" required/>
          <button className={btn+' w-full'} disabled={salvando||carregando} type="submit">{salvando?'Salvando...':'Adicionar pagamento'}</button>
          <p className="text-xs text-gray-500">Estes pagamentos ficam em controle separado e não alteram o caixa principal.</p>
        </form>}
      </div>
    </section>
  </main>;
}
