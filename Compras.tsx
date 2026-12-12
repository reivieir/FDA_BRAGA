import React,{useEffect,useMemo,useState} from "react";

type Item={
  id:string;tipo:"pix"|"mercado";estabelecimento:string;
  valor_centavos:number;data_compra:string;observacao:string;
  nome_arquivo:string;mime:string;tamanho_bytes:number;
  incluir_total:boolean;criado_em:string;
};
type Props={supabase:any;close:()=>void};
const btn="rounded-xl bg-[#0D6B8C] px-4 py-3 font-bold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40";
const input="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-[#061B30] outline-none focus:ring-2 focus:ring-sky-200";
const moeda=(v:number)=> (Number(v||0)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const hoje=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const converterValor=(v:string)=>{const n=v.trim().replace(/\s/g,"").replace(/\./g,"").replace(",",".");if(!/^\d+(?:\.\d{1,2})?$/.test(n))return NaN;return Math.round(Number(n)*100);};
const csvCell=(v:unknown)=>{const text=String(v??"");const safe=/^[\s]*[=+\-@\t\r]/.test(text)?"'"+text:text;return '"'+safe.replace(/"/g,'""')+'"';};
const dia=(v:string)=>{if(!v)return"";const [y,m,d]=v.slice(0,10).split("-");return [d,m,y].join("/");};

export default function Compras({supabase,close}:Props){
  const [senha,S]=useState("");
  const [autorizado,A]=useState(false);
  const [aba,ABA]=useState<"novo"|"lista">("novo");
  const [tipo,T]=useState<"pix"|"mercado">("mercado");
  const [estabelecimento,EST]=useState("");
  const [valor,V]=useState("");
  const [dataCompra,DT]=useState(hoje());
  const [observacao,OBS]=useState("");
  const [arquivo,F]=useState<File|null>(null);
  const [incluirTotal,INC]=useState(true);
  const [itens,IT]=useState<Item[]>([]);
  const [itensPublicos,PUB]=useState<Item[]>([]);
  const [carregandoPublico,CP]=useState(true);
  const [erroPublico,EP]=useState("");
  const [carregando,B]=useState(false);
  const [abrindo,AB]=useState<string|null>(null);
  const [erro,E]=useState("");
  const [sucesso,OK]=useState("");
  const [tipoFiltro,TF]=useState<"todos"|"pix"|"mercado">("todos");
  const [mesFiltro,MF]=useState("todos");

  const api=async(body:any)=>{
    const {data,error}=await supabase.functions.invoke("fda-compras",{body});
    if(error){
      let message=error.message||"Erro de conexão";
      try{
        const resp=error?.context;
        if(resp && typeof resp.json==="function"){
          const detalhe=await resp.json();
          message=detalhe?.error||detalhe?.message||message;
        }
      }catch{}
      throw new Error(message);
    }
    if(data?.error)throw new Error(data.error);
    return data;
  };
  const consultarPublico=async()=>{
    const {data,error}=await supabase.rpc("fda_compras_listagem_publica");
    if(error)throw error;
    PUB(Array.isArray(data)?data:[]);
    EP("");
  };
  useEffect(()=>{
    let ativo=true;
    CP(true);
    supabase.rpc("fda_compras_listagem_publica").then(({data,error}:any)=>{
      if(!ativo)return;
      if(error)EP(error.message||"Erro ao consultar a lista.");
      else {PUB(Array.isArray(data)?data:[]);EP("");}
      CP(false);
    }).catch((ex:any)=>{if(ativo){EP(ex.message||"Erro de conexão.");CP(false);}});
    return()=>{ativo=false;};
  },[supabase]);
  const consultar=async(secret=senha)=>{
    const data=await api({action:"list",senha:secret});
    IT(Array.isArray(data?.itens)?data.itens:[]);
  };
  const entrar=async(e:React.FormEvent)=>{
    e.preventDefault();B(true);E("");OK("");
    try{
      await api({action:"login",senha});
      await consultar();
      A(true);
      ABA("novo");
    }catch(ex:any){E(ex.message||"Não foi possível entrar.");}
    finally{B(false);}
  };
  const salvar=async(e:React.FormEvent)=>{
    e.preventDefault();E("");OK("");
    const centavos=converterValor(valor);
    if(!Number.isSafeInteger(centavos)||centavos<=0||centavos>1000000000){E("Informe um valor válido, como 125,90.");return;}
    if(!arquivo||arquivo.size===0||arquivo.size>10*1024*1024){E("Selecione um comprovante de até 10 MB.");return;}
    if(estabelecimento.trim().length<2){E("Informe o mercado ou o destinatário do Pix.");return;}
    const form=new FormData();
    form.append("action","upload");form.append("senha",senha);
    form.append("tipo",tipo);form.append("estabelecimento",estabelecimento.trim());
    form.append("valor_centavos",String(centavos));form.append("data_compra",dataCompra);
    form.append("observacao",observacao.trim());
    form.append("incluir_total",String(incluirTotal));
    form.append("arquivo",arquivo,arquivo.name);
    B(true);
    try{
      await api(form);
      await consultar();
      await consultarPublico();
      EST("");V("");OBS("");F(null);INC(true);
      const fileEl=document.getElementById("fda-arquivo-compras") as HTMLInputElement|null;
      if(fileEl)fileEl.value="";
      OK("Comprovante salvo com segurança. Ele já aparece na aba Lançamentos.");
    }catch(ex:any){E(ex.message||"Não foi possível salvar o comprovante.");}
    finally{B(false);}
  };
  const abrir=async(p:Item)=>{
    E("");AB(p.id);
    const nova=window.open("about:blank","_blank");
    try{
      const data=await api({action:"open",senha,id:p.id});
      if(!data?.url)throw new Error("Não foi possível gerar o acesso ao documento.");
      if(nova)nova.location.href=data.url;
      else window.location.assign(data.url);
    }catch(ex:any){nova?.close();E(ex.message||"Erro ao abrir documento.");}
    finally{AB(null);}
  };
  const excluir=async(p:Item)=>{
    if(!window.confirm("Excluir o comprovante de "+p.estabelecimento+" ("+moeda(p.valor_centavos)+")? Essa ação remove o arquivo e o lançamento."))return;
    E("");OK("");B(true);
    try{
      await api({action:"delete",senha,id:p.id});
      await consultar();
      await consultarPublico();
      OK("Documento e lançamento excluídos.");
    }catch(ex:any){E(ex.message||"Erro ao excluir.");}
    finally{B(false);}
  };
  const mesesPublicos=useMemo(()=>Array.from(new Set(itensPublicos.map(p=>p.data_compra.slice(0,7)))).sort().reverse(),[itensPublicos]);
  const filtradosPublicos=useMemo(()=>itensPublicos.filter(p=>
    (tipoFiltro==="todos"||p.tipo===tipoFiltro)&&
    (mesFiltro==="todos"||p.data_compra.startsWith(mesFiltro))
  ),[itensPublicos,tipoFiltro,mesFiltro]);
  const totalPublico=filtradosPublicos.filter(p=>p.incluir_total).reduce((a,p)=>a+Number(p.valor_centavos),0);
  const totalPorTipoPublico=(tipoAlvo:Item["tipo"])=>filtradosPublicos.filter(p=>p.tipo===tipoAlvo&&p.incluir_total).reduce((a,p)=>a+Number(p.valor_centavos),0);
  const meses=useMemo(()=>Array.from(new Set(itens.map(p=>p.data_compra.slice(0,7)))).sort().reverse(),[itens]);
  const filtrados=useMemo(()=>itens.filter(p=>
    (tipoFiltro==="todos"||p.tipo===tipoFiltro)&&
    (mesFiltro==="todos"||p.data_compra.startsWith(mesFiltro))
  ),[itens,tipoFiltro,mesFiltro]);
  const total=filtrados.filter(p=>p.incluir_total).reduce((a,p)=>a+Number(p.valor_centavos),0);
  const porTipo=(tipoAlvo:Item["tipo"])=>filtrados.filter(p=>p.tipo===tipoAlvo&&p.incluir_total).reduce((a,p)=>a+Number(p.valor_centavos),0);
  const exportar=()=>{
    const cols=["Data","Tipo","Estabelecimento","Valor (R$)","Somar ao total","Observação","Nome do arquivo"];
    const rows=filtrados.map(p=>[
      dia(p.data_compra),p.tipo==="pix"?"Pix":"Mercado",
      p.estabelecimento,(Number(p.valor_centavos)/100).toFixed(2).replace(".",","),
      p.incluir_total?"Sim":"Não",p.observacao||"",p.nome_arquivo
    ].map(csvCell).join(";"));
    const txt="\uFEFFsep=;\r\n"+cols.map(csvCell).join(";")+"\r\n"+rows.join("\r\n")+"\r\n";
    const obj=URL.createObjectURL(new Blob([txt],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=obj;a.download="Compras_FDA_"+(mesFiltro==="todos"?"geral":mesFiltro)+".csv";
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(obj),1200);
  };
  return <main className="min-h-screen bg-[#F4F5F7] p-4 text-[#061B30]">
    <section className="mx-auto max-w-2xl space-y-4 pb-12">
      <button type="button" onClick={close} className="font-bold text-[#0D6B8C]">← Voltar ao início</button>
      <div className="rounded-3xl bg-[#061B30] p-6 text-white shadow-md">
        <p className="text-xs font-black uppercase tracking-widest text-[#CBAA61]">Família FDA · Bragança</p>
        <h1 className="mt-2 text-3xl font-black">🛒 Compras e comprovantes</h1>
        <p className="mt-2 text-sm text-slate-200">Notas do mercado e comprovantes de Pix, tudo organizado num só lugar.</p>
      </div>
      {!autorizado&&<div className="space-y-4">
        <div className="rounded-3xl bg-white p-4 shadow-sm space-y-3">
          <h2 className="text-xl font-black">📋 Compras realizadas</h2>
          <p className="text-sm text-gray-600">Esta lista é aberta à família. Os arquivos originais, comprovantes de Pix e ações de edição continuam reservados ao administrador.</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-sky-50 p-3"><p className="text-xs text-gray-600">Total das compras</p><p className="text-xl font-black">{moeda(totalPublico)}</p></div>
            <div className="rounded-2xl bg-gray-100 p-3"><p className="text-xs text-gray-600">Lançamentos</p><p className="text-xl font-black">{filtradosPublicos.length}</p></div>
            <div className="rounded-2xl bg-gray-50 p-3"><p className="text-xs text-gray-600">Mercado</p><p className="text-lg font-black">{moeda(totalPorTipoPublico("mercado"))}</p></div>
            <div className="rounded-2xl bg-gray-50 p-3"><p className="text-xs text-gray-600">Pix</p><p className="text-lg font-black">{moeda(totalPorTipoPublico("pix"))}</p></div>
          </div>
          <p className="text-xs text-gray-500">Valores marcados como “Somar ao total”. Documentos duplicados não entram duas vezes no total.</p>
          <div className="grid grid-cols-2 gap-2">
            <select className={input} aria-label="Filtrar tipo de compra" value={tipoFiltro} onChange={e=>TF(e.target.value as "todos"|"pix"|"mercado")}>
              <option value="todos">Todos os tipos</option><option value="mercado">Mercado</option><option value="pix">Pix</option>
            </select>
            <select className={input} aria-label="Filtrar mês da compra" value={mesFiltro} onChange={e=>MF(e.target.value)}>
              <option value="todos">Todos os meses</option>
              {mesesPublicos.map(m=><option value={m} key={m}>{m.slice(5,7)+"/"+m.slice(0,4)}</option>)}
            </select>
          </div>
          <button type="button" className="rounded-xl border px-3 py-2 text-sm font-bold" disabled={carregandoPublico} onClick={async()=>{
            CP(true);EP("");
            try{await consultarPublico();}catch(ex:any){EP(ex.message||"Erro ao atualizar as compras.");}
            finally{CP(false);}
          }}>↻ Atualizar compras</button>
          {erroPublico&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erroPublico}</p>}
        </div>
        {carregandoPublico?<div className="rounded-2xl bg-white p-5 text-sm text-gray-500">Carregando compras...</div>:
          filtradosPublicos.length===0?<div className="rounded-2xl bg-white p-5 text-sm text-gray-500">Nenhuma compra cadastrada neste filtro.</div>:
          filtradosPublicos.map(p=><div key={p.id} className="rounded-2xl bg-white p-4 shadow-sm space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0D6B8C]">{p.tipo==="pix"?"💸 PIX":"🛒 MERCADO"} · {dia(p.data_compra)}</p>
                <h3 className="font-black break-words">{p.estabelecimento}</h3>
              </div>
              <p className="text-lg font-black whitespace-nowrap">{moeda(p.valor_centavos)}</p>
            </div>
            {p.observacao&&<p className="text-sm text-gray-600 break-words">{p.observacao}</p>}
            {!p.incluir_total&&<p className="text-xs text-gray-500">Registrado sem somar ao total (ex.: nota e Pix da mesma compra).</p>}
          </div>)}
      </div>}
      {!autorizado?<details className="rounded-3xl bg-white p-5 shadow-sm"><summary className="cursor-pointer text-base font-black text-[#0D6B8C]">🔒 ADM: adicionar compras e ver comprovantes</summary><form className="mt-4 space-y-4" onSubmit={entrar}>
        <h2 className="text-xl font-black">🔐 Acesso ao ADM</h2>
        <p className="text-sm text-gray-600">Para proteger informações bancárias presentes nos comprovantes, somente o organizador pode incluir ou abrir os arquivos.</p>
        <label htmlFor="compras-senha" className="block text-sm font-bold">Senha do módulo Compras</label>
        <input id="compras-senha" className={input} type="password" autoComplete="off" value={senha} onChange={e=>S(e.target.value)} placeholder="Sua senha ADM" required/>
        <button className={btn+" w-full"} type="submit" disabled={carregando||!senha}>{carregando?"Verificando...":"Entrar"}</button>
        {erro&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      </form></details>:<>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3">
          <span className="text-sm font-bold text-emerald-700">🔒 Área protegida</span>
          <button type="button" onClick={()=>{A(false);S("");IT([]);E("");OK("");}} className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-bold">Sair do ADM</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={()=>{ABA("novo");E("");OK("");}} className={"rounded-xl p-3 font-bold "+(aba==="novo"?"bg-[#0D6B8C] text-white":"bg-white border text-[#061B30]")}>📎 Novo comprovante</button>
          <button type="button" onClick={()=>{ABA("lista");E("");OK("");}} className={"rounded-xl p-3 font-bold "+(aba==="lista"?"bg-[#0D6B8C] text-white":"bg-white border text-[#061B30]")}>📋 Lançamentos ({itens.length})</button>
        </div>
        {erro&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
        {sucesso&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{sucesso}</p>}
        {aba==="novo"?<div className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-xl font-black">Adicionar compra</h2>
          <p className="mt-1 text-sm text-gray-600">Cadastre os valores manualmente e anexe a foto ou o PDF original. Aceita arquivos de até 10 MB.</p>
          <form className="mt-4 space-y-4" onSubmit={salvar}>
            <div className="space-y-1">
              <label className="block text-sm font-bold" htmlFor="compras-tipo">Tipo de documento</label>
              <select id="compras-tipo" className={input} value={tipo} onChange={e=>T(e.target.value as "pix"|"mercado")}>
                <option value="mercado">🛒 Nota do mercado</option>
                <option value="pix">💸 Comprovante de Pix</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="compras-local" className="block text-sm font-bold">{tipo==="pix"?"Destino do Pix / fornecedor":"Mercado / estabelecimento"}</label>
              <input id="compras-local" className={input} value={estabelecimento} onChange={e=>EST(e.target.value)} placeholder={tipo==="pix"?"Ex.: Açougue do bairro":"Ex.: Supermercado"} maxLength={120} required/>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><label htmlFor="compras-valor" className="block text-sm font-bold">Valor (R$)</label>
                <input id="compras-valor" className={input} value={valor} onChange={e=>V(e.target.value)} inputMode="decimal" placeholder="Ex.: 125,90" required/>
              </div>
              <div className="space-y-1"><label htmlFor="compras-data" className="block text-sm font-bold">Data da compra</label>
                <input id="compras-data" className={input} type="date" value={dataCompra} onChange={e=>DT(e.target.value)} required/>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="compras-obs" className="block text-sm font-bold">Descrição (opcional)</label>
              <textarea id="compras-obs" className={input} value={observacao} onChange={e=>OBS(e.target.value)} rows={2} maxLength={500} placeholder="Ex.: Carnes para o Natal, mercado, bebidas..."/>
            </div>
            <div className="space-y-1">
              <label htmlFor="fda-arquivo-compras" className="block text-sm font-bold">Anexar comprovante ou nota *</label>
              <input id="fda-arquivo-compras" className={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={e=>F(e.target.files?.[0]||null)} required={!arquivo}/>
              <p className="text-xs text-gray-500">{arquivo?arquivo.name+" · "+(arquivo.size/1024/1024).toFixed(2)+" MB":"Pode tirar foto ou selecionar arquivo do celular. PDF, JPG, PNG, WEBP e HEIC."}</p>
            </div>
            <label className="flex items-start gap-3 rounded-2xl bg-sky-50 p-3 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[#0D6B8C]" checked={incluirTotal} onChange={e=>INC(e.target.checked)}/>
              <span><strong>Somar ao total de compras</strong><br/>Se enviar a nota e o Pix da <strong>mesma compra</strong>, desmarque esta opção no segundo documento para não contar duas vezes.</span>
            </label>
            <button className={btn+" w-full"} type="submit" disabled={carregando||!arquivo}>{carregando?"Enviando comprovante...":"💾 Salvar compra e arquivo"}</button>
          </form>
        </div>:<div className="space-y-4">
          <div className="rounded-3xl bg-white p-4 space-y-3">
            <h2 className="text-xl font-black">📊 Resumo das compras</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-sky-50 p-3"><p className="text-xs text-gray-600">Total registrado</p><p className="text-xl font-black">{moeda(total)}</p></div>
              <div className="rounded-2xl bg-gray-100 p-3"><p className="text-xs text-gray-600">Documentos</p><p className="text-xl font-black">{filtrados.length}</p></div>
              <div className="rounded-2xl bg-gray-50 p-3"><p className="text-xs text-gray-600">Notas do mercado</p><p className="text-lg font-black">{moeda(porTipo("mercado"))}</p></div>
              <div className="rounded-2xl bg-gray-50 p-3"><p className="text-xs text-gray-600">Comprovantes Pix</p><p className="text-lg font-black">{moeda(porTipo("pix"))}</p></div>
            </div>
            <p className="text-xs text-gray-500">Os totais consideram apenas documentos marcados como “Somar ao total”.</p>
            <div className="grid grid-cols-2 gap-2">
              <select className={input} aria-label="Filtrar tipo" value={tipoFiltro} onChange={e=>TF(e.target.value as any)}>
                <option value="todos">Todos os tipos</option><option value="mercado">Notas do mercado</option><option value="pix">Pix</option>
              </select>
              <select className={input} aria-label="Filtrar mês" value={mesFiltro} onChange={e=>MF(e.target.value)}>
                <option value="todos">Todos os meses</option>
                {meses.map(m=><option value={m} key={m}>{m.slice(5,7)+"/"+m.slice(0,4)}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="rounded-xl border px-3 py-2 text-sm font-bold" disabled={carregando} onClick={async()=>{B(true);E("");try{await consultar();}catch(ex:any){E(ex.message);}finally{B(false);}}}>↻ Atualizar</button>
              <button type="button" className="rounded-xl border px-3 py-2 text-sm font-bold" disabled={!filtrados.length} onClick={exportar}>⬇ Exportar lista (Excel/CSV)</button>
            </div>
          </div>
          {filtrados.length===0?<div className="rounded-2xl bg-white p-5 text-sm text-gray-500">Nenhum comprovante encontrado. Use a aba “Novo comprovante” para começar.</div>:filtrados.map(p=><div key={p.id} className="rounded-2xl bg-white p-4 shadow-sm space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0D6B8C]">{p.tipo==="pix"?"💸 PIX":"🛒 NOTA DO MERCADO"} · {dia(p.data_compra)}</p>
                <h3 className="font-black break-words">{p.estabelecimento}</h3>
              </div>
              <p className="text-lg font-black whitespace-nowrap">{moeda(p.valor_centavos)}</p>
            </div>
            {p.observacao&&<p className="text-sm text-gray-600 break-words">{p.observacao}</p>}
            <p className="text-xs text-gray-500 break-all">📎 {p.nome_arquivo}{!p.incluir_total?" · Não somado ao total":""}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn+" text-sm"} disabled={abrindo===p.id} onClick={()=>abrir(p)}>{abrindo===p.id?"Abrindo...":"👁 Ver comprovante"}</button>
              <button type="button" className="rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-red-700 disabled:opacity-40" disabled={carregando} onClick={()=>excluir(p)}>Excluir</button>
            </div>
          </div>)}
        </div>}
      </>}
    </section>
  </main>;
}
