import React,{useEffect,useState} from 'react';

type Pessoa={id:number;nome:string;pago_centavos:number};
type Pagamento={id:number;participante_id:number;nome:string;valor_centavos:number;criado_em:string};
type PagamentoFornecedor={id:number;valor_centavos:number;criado_em:string};
type ChoppData={litros:number;preco_litro_centavos:number;ajuste_total_centavos:number;adiantamento_fornecedor_centavos:number;total_pago_fornecedor_centavos:number;pagamentos_fornecedor:PagamentoFornecedor[];participantes:Pessoa[];pagamentos:Pagamento[];total_pago_centavos:number};
type Props={supabase:any;close:()=>void;onPayment:(cents:number)=>void};
const saldoLiquido=(d:ChoppData)=>Number(d?.total_pago_centavos||0)-Number(d?.total_pago_fornecedor_centavos??d?.adiantamento_fornecedor_centavos??0);
const dinheiro=(centavos:number)=> (centavos/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export default function Chopp({supabase,close,onPayment}:Props){
  const [dados,D]=useState<ChoppData|null>(null);
  const [erro,E]=useState('');
  const [carregando,L]=useState(true);
  const [admin,A]=useState(false);
  const [senha,S]=useState('');
  const [participante,P]=useState('');
  const [valor,V]=useState('');
  const [valorFornecedor,VF]=useState('');
  const [salvando,B]=useState(false);
  const [sucesso,OK]=useState('');
  const [editando,ED]=useState<number|null>(null);
  const [valorEdicao,VE]=useState('');
  const btn='rounded-xl bg-[#0D6B8C] px-4 py-3 text-white font-bold disabled:opacity-40';
  const field='w-full rounded-xl border border-gray-200 bg-white p-3 text-[#061B30]';
  useEffect(()=>{let ativo=true;(async()=>{
    const {data,error}=await supabase.rpc('fda_chopp_consultar');
    if(!ativo)return;
    if(error) E(error.message||'Não foi possível consultar os pagamentos.');
    else {D(data);onPayment(saldoLiquido(data));}
    L(false);
  })();return()=>{ativo=false;};},[supabase]);
  const parseCentavos=(v:string)=>{
    const normal=v.trim().replace(/\s/g,'').replace(/\./g,'').replace(',','.');
    if(!/^\d+(\.\d{1,2})?$/.test(normal))return NaN;
    return Math.round(Number(normal)*100);
  };
  const aplicarDados=(d:ChoppData)=>{D(d);onPayment(saldoLiquido(d));};
  const editar=async(p:Pagamento)=>{
    E('');OK('');
    if(!senha){E('Informe a senha ADM para editar o pagamento.');return;}
    const cents=parseCentavos(valorEdicao);
    if(!Number.isSafeInteger(cents)||cents<=0||cents>total){E('Informe um novo valor válido.');return;}
    B(true);
    const {data,error}=await supabase.rpc('fda_chopp_editar',{p_senha:senha,p_pagamento_id:p.id,p_novo_valor_centavos:cents});
    B(false);
    if(error){E(error.message||'Não foi possível editar o pagamento.');return;}
    aplicarDados(data);ED(null);VE('');
    OK('Pagamento de '+p.nome+' alterado para '+dinheiro(cents)+'.');
  };
  const excluir=async(p:Pagamento)=>{
    E('');OK('');
    if(!senha){E('Informe a senha ADM para excluir o pagamento.');return;}
    if(!window.confirm('Excluir o pagamento de '+dinheiro(p.valor_centavos)+' de '+p.nome+'? O valor será retirado dos totais.'))return;
    B(true);
    const {data,error}=await supabase.rpc('fda_chopp_excluir',{p_senha:senha,p_pagamento_id:p.id});
    B(false);
    if(error){E(error.message||'Não foi possível excluir o pagamento.');return;}
    aplicarDados(data);ED(null);VE('');
    OK('Pagamento excluído dos totais. A correção ficou registrada no histórico.');
  };
  const litros=dados?.litros??150;
  const precoLitro=dados?.preco_litro_centavos??1150;
  const frete=dados?.ajuste_total_centavos??5000;
  const total=litros*precoLitro+frete;
  const quantidade=dados?.participantes.length??0;
  const cota=quantidade?Math.ceil(total/(quantidade*100))*100:0;
  const metaRateio=cota*quantidade;
  const excedenteRateio=Math.max(0,metaRateio-total);
  const adto=dados?.adiantamento_fornecedor_centavos??45000;
  const pago=dados?.total_pago_centavos||0;
  const pagoFornecedor=dados?.total_pago_fornecedor_centavos??adto;
  const restanteFornecedor=Math.max(0,total-pagoFornecedor);
  const saldoChopp=pago-pagoFornecedor;
  const pagarFornecedor=async(e:React.FormEvent)=>{
    e.preventDefault();E('');OK('');
    const cents=parseCentavos(valorFornecedor);
    if(!Number.isSafeInteger(cents)||cents<=0||cents>restanteFornecedor){E('Informe um valor válido de até '+dinheiro(restanteFornecedor)+'.');return;}
    if(!senha.trim()){E('Informe a senha ADM.');return;}
    if(!window.confirm('Registrar pagamento de '+dinheiro(cents)+' ao fornecedor do Chopp?'))return;
    B(true);
    const {data,error}=await supabase.rpc('fda_chopp_fornecedor_registrar',{p_senha:senha.trim(),p_valor_centavos:cents});
    B(false);
    if(error){E(error.message||'Não foi possível registrar o pagamento.');return;}
    aplicarDados(data);VF('');OK('Pagamento ao fornecedor de '+dinheiro(cents)+' registrado.');
  };
  const estornarFornecedor=async(p:PagamentoFornecedor)=>{
    E('');OK('');
    if(!senha.trim()){E('Informe a senha ADM.');return;}
    if(!window.confirm('Estornar o registro de '+dinheiro(p.valor_centavos)+' ao fornecedor?'))return;
    B(true);
    const {data,error}=await supabase.rpc('fda_chopp_fornecedor_estornar',{p_senha:senha.trim(),p_pagamento_id:p.id});
    B(false);
    if(error){E(error.message||'Não foi possível estornar o registro.');return;}
    aplicarDados(data);OK('Registro de pagamento ao fornecedor estornado.');
  };
  const pagar=async(e:React.FormEvent)=>{
    e.preventDefault();E('');OK('');
    if(!participante){E('Selecione quem fez o pagamento.');return;}
    const cents=parseCentavos(valor);
    if(!Number.isSafeInteger(cents)||cents<=0||cents>total){E('O valor informado não é válido.');return;}
    if(!senha){E('Informe a senha ADM para registrar o pagamento.');return;}
    B(true);
    const {data,error}=await supabase.rpc('fda_chopp_registrar',{p_senha:senha,p_participante_id:Number(participante),p_valor_centavos:cents});
    B(false);
    if(error){E(error.message||'Não foi possível salvar.');return;}
    aplicarDados(data);V('');
    const nome=data.participantes.find((p:Pessoa)=>p.id===Number(participante))?.nome||'Participante';
    OK('Pagamento de '+dinheiro(cents)+' registrado para '+nome+'.');
  };
  return <main className="min-h-screen bg-[#F4F5F7] p-4 text-[#061B30]">
    <section className="mx-auto max-w-xl space-y-4">
      <button className="font-bold text-[#0D6B8C]" onClick={close}>← Voltar ao início</button>
      <div className="rounded-3xl bg-[#061B30] p-6 text-white shadow-lg">
        <div className="flex justify-between items-center gap-2"><h1 className="text-3xl font-black">🍺 Chopp</h1><span className="rounded-full bg-white/10 px-3 py-2 text-xs font-bold">{dados?quantidade:'…'} participantes</span></div>
        <p className="mt-3 text-sm text-white/75">{litros} litros · {dinheiro(precoLitro)} por litro</p>
        <p className="mt-1 text-xs text-white/70">Chopp: {dinheiro(litros*precoLitro)} + frete: {dinheiro(frete)}</p>
        <p className="mt-2 text-4xl font-black">{dinheiro(total)}</p>
        <p className="text-xs text-white/70">Valor total do chopp com frete</p>
        {quantidade>0&&<div className="mt-4 rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/75">Valor por pessoa ({quantidade} participantes)</p><p className="mt-1 text-2xl font-black">{dinheiro(cota)}</p><p className="mt-1 text-xs text-white/70">Meta do rateio: {dinheiro(metaRateio)}{excedenteRateio>0?' · Excedente previsto: '+dinheiro(excedenteRateio):''}</p></div>}
        <div className="grid grid-cols-2 gap-3 mt-5">
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/75">Total pago ao fornecedor</p><p className="mt-1 text-lg font-black">{dinheiro(pagoFornecedor)}</p></div>
          <div className={"rounded-2xl p-3 "+(restanteFornecedor===0?"bg-emerald-700/40":"bg-white/10")}><p className="text-xs text-white/75">Restante ao fornecedor</p><p className="mt-1 text-lg font-black">{dinheiro(restanteFornecedor)}</p>{restanteFornecedor===0&&<p className="text-xs font-bold text-emerald-200">✓ Quitado</p>}</div>
          <div className="rounded-2xl bg-emerald-700/40 p-3"><p className="text-xs text-white/75">Recebido dos membros</p><p className="mt-1 text-lg font-black">{dinheiro(pago)}</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/75">Falta para cobrir o custo</p><p className="mt-1 text-lg font-black">{dinheiro(Math.max(0,total-pago))}</p></div>
        </div>
        <div className="mt-3 rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/75">Saldo em caixa do Chopp</p><p className={"mt-1 text-2xl font-black "+(saldoChopp<0?"text-red-200":"text-emerald-200")}>{dinheiro(saldoChopp)}</p><p className="text-xs text-white/60 mt-1">Recebido dos participantes menos os pagamentos ao fornecedor, incluindo o adiantamento.</p></div>
      </div>
      {erro&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700">{erro}</p>}
      {sucesso&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">{sucesso}</p>}
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex justify-between items-center gap-3">
          <h2 className="text-xl font-black">Administração</h2>
          <button className="rounded-xl border px-3 py-2 text-sm font-bold" type="button" onClick={()=>{A(!admin);S('');E('');ED(null);VE('');VF('');}}>
            {admin?'Fechar ADM':'🔒 Modo ADM'}
          </button>
        </div>
        {admin&&<div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3 space-y-2">
          <label htmlFor="chopp-senha" className="block text-sm font-bold">Senha ADM</label>
          <input id="chopp-senha" className={field} type="password" inputMode="numeric" autoComplete="off" value={senha} onChange={e=>S(e.target.value)} placeholder="Informe sua senha ADM"/>
          <p className="text-xs text-gray-600">A senha é usada nos lançamentos de participantes e fornecedor.</p>
        </div>}
      </div>
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="text-xl font-black">Pagamentos ao fornecedor</h2>
        <div className="mt-3 flex justify-between border-b border-gray-100 py-3"><span>Adiantamento já pago</span><strong>{dinheiro(adto)}</strong></div>
        {(dados?.pagamentos_fornecedor||[]).map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 py-3">
          <div><p className="font-bold">{dinheiro(p.valor_centavos)}</p><p className="text-xs text-gray-500">Registrado em {new Date(p.criado_em).toLocaleDateString('pt-BR')}</p></div>
          {admin&&<button type="button" className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700" disabled={salvando} onClick={()=>estornarFornecedor(p)}>Estornar registro</button>}
        </div>)}
        <div className="mt-3 flex justify-between font-bold"><span>Saldo a pagar</span><span className={restanteFornecedor===0?'text-emerald-700':'text-amber-700'}>{dinheiro(restanteFornecedor)}</span></div>
        {admin&&restanteFornecedor>0&&<form className="mt-4 space-y-3" onSubmit={pagarFornecedor}>
          <label className="block text-sm font-bold" htmlFor="valor-fornecedor">Valor pago à empresa (R$)</label>
          <input id="valor-fornecedor" className={field} inputMode="decimal" value={valorFornecedor} onChange={e=>VF(e.target.value)} placeholder="Ex.: 1.325,00" required/>
          <button type="button" className="w-full rounded-xl border px-4 py-3 font-bold text-[#0D6B8C]" onClick={()=>VF((restanteFornecedor/100).toFixed(2).replace('.',','))}>Preencher saldo restante</button>
          <button type="submit" className={btn+' w-full'} disabled={salvando||carregando}>{salvando?'Salvando...':'Registrar pagamento ao fornecedor'}</button>
        </form>}
        {!admin&&restanteFornecedor>0&&<p className="mt-3 text-sm text-gray-500">Abra o Modo ADM para lançar um pagamento.</p>}
      </div>
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="text-xl font-black mb-3">Pagamentos por participante</h2>
        {carregando?<p>Carregando pagamentos...</p>:dados?.participantes.map(p=><div className="border-b border-gray-100 py-3" key={p.id}>
          <div className="flex justify-between gap-4">
            <span className="font-semibold">{p.nome}</span>
            <div className="text-right"><span className={'font-bold tabular-nums '+(p.pago_centavos?'text-emerald-700':'text-gray-400')}>Pago: {dinheiro(p.pago_centavos)}</span><p className="text-xs text-gray-500">Cota: {dinheiro(cota)}</p><p className={'mt-1 text-xs font-bold '+(p.pago_centavos<cota?'text-amber-700':'text-emerald-700')}>{p.pago_centavos<cota?'Falta: '+dinheiro(cota-p.pago_centavos):p.pago_centavos>cota?'Pago a mais: '+dinheiro(p.pago_centavos-cota):'Quitado'}</p></div>
          </div>
          {admin&&(dados?.pagamentos||[]).filter(x=>x.participante_id===p.id).map(x=><div key={x.id} className="mt-2 rounded-xl bg-[#F4F5F7] p-3">
            {editando===x.id?
              <div className="space-y-2">
                <label className="block text-xs font-bold">Corrigir valor de {p.nome} (R$)</label>
                <input className={field} inputMode="decimal" value={valorEdicao} onChange={e=>VE(e.target.value)} placeholder="Ex.: 100,00" />
                <div className="flex flex-wrap gap-2">
                  <button className={btn} type="button" disabled={salvando} onClick={()=>editar(x)}>{salvando?'Salvando...':'Salvar alteração'}</button>
                  <button className="rounded-xl border bg-white px-4 py-3 font-bold" type="button" disabled={salvando} onClick={()=>{ED(null);VE('');}}>Cancelar</button>
                </div>
              </div>:
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div><p className="text-sm font-bold">{dinheiro(x.valor_centavos)}</p><p className="text-xs text-gray-500">Pagamento registrado em {new Date(x.criado_em).toLocaleDateString('pt-BR')}</p></div>
                <div className="flex gap-2">
                  <button className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm font-bold text-[#0D6B8C] disabled:opacity-50" type="button" disabled={salvando} onClick={()=>{ED(x.id);VE((x.valor_centavos/100).toFixed(2).replace('.',','));E('');OK('');}}>Editar</button>
                  <button className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-50" type="button" disabled={salvando} onClick={()=>excluir(x)}>Excluir</button>
                </div>
              </div>}
          </div>)}
        </div>)}
        <p className="mt-4 text-sm text-gray-500">Você pode registrar mais de um pagamento por pessoa. Os valores são somados automaticamente.</p>
      </div>
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-black text-xl">🔒 Lançar pagamento</h2>
          <p className="text-sm text-gray-500">Abra o Modo ADM acima para registrar um pagamento.</p>
        </div>
        {admin&&<form className="mt-4 space-y-3" onSubmit={pagar}>
          <label className="block text-sm font-bold">Quem pagou?</label>
          <select className={field} required value={participante} onChange={e=>P(e.target.value)}>
            <option value="">Selecione o participante</option>
            {(dados?.participantes||[]).map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          <label className="block text-sm font-bold">Quanto pagou? (R$)</label>
          <input className={field} value={valor} onChange={e=>V(e.target.value)} inputMode="decimal" placeholder="Ex.: 100,00" required/>

          <button className={btn+' w-full'} disabled={salvando||carregando} type="submit">{salvando?'Salvando...':'Adicionar pagamento'}</button>
          <p className="text-xs text-gray-500">Estes pagamentos ficam em controle separado e não alteram o caixa principal.</p>
        </form>}
      </div>
    </section>
  </main>;
}
