import { useEffect, useState } from 'react';
import { api } from './api';
import { usePainel } from './contexto';

const PASSOS: Record<string, { titulo: string; texto: string; href: string; acao: string }> = {
  clinica: {
    titulo: 'Logo e site da clínica',
    texto: 'Logo, fotos e textos: o site de agendamento fica com a cara da clínica.',
    href: '#clinica',
    acao: 'Abrir Clínica e site',
  },
  horarios: {
    titulo: 'Horários dos profissionais',
    texto: 'Sem horário, a agenda não oferece vaga, nem no site.',
    href: '#profissionais',
    acao: 'Abrir Profissionais',
  },
  servicos: {
    titulo: 'Cadastre os serviços',
    texto: 'Pelo menos 3, com duração e preço: é o que o paciente escolhe ao marcar.',
    href: '#servicos',
    acao: 'Abrir Serviços',
  },
  pacientes: {
    titulo: 'Traga os pacientes',
    texto: 'Importe a planilha que você já usa. Em minutos, os retornos começam a aparecer.',
    href: '#pacientes',
    acao: 'Importar planilha',
  },
  whatsapp: {
    titulo: 'Conecte o WhatsApp',
    texto: 'Lembretes e confirmações saem do número da clínica. É só ler um QR code.',
    href: '#clinica',
    acao: 'Conectar',
  },
  site: {
    titulo: 'Divulgue o site de agendamento',
    texto: 'Ponha o link no Instagram e no Google. O primeiro agendamento online marca este passo.',
    href: '#clinica',
    acao: 'Ver o link do site',
  },
};

/**
 * Primeiros passos da clínica nova, no topo do Painel. Cada passo se marca sozinho quando é
 * feito; com tudo pronto (ou ocultado), o cartão some.
 */
export function PrimeirosPassos() {
  const { vinculo } = usePainel();
  const chave = `tt:primeiros-passos-ocultos:${vinculo.tenantId}`;
  const [passos, setPassos] = useState<Array<{ id: string; done: boolean }> | null>(null);
  const [oculto, setOculto] = useState(() => {
    try {
      return localStorage.getItem(chave) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (oculto) return;
    api.onboarding().then(
      (r) => setPassos(r.steps.filter((p) => PASSOS[p.id])),
      () => setPassos(null),
    );
  }, [oculto]);

  if (oculto || !passos) return null;
  const pendentes = passos.filter((p) => !p.done);
  const prontos = passos.filter((p) => p.done);
  if (pendentes.length === 0) return null;
  const proximo = pendentes[0]!;

  function ocultar() {
    try {
      localStorage.setItem(chave, '1');
    } catch {
      /* sem armazenamento: some só até recarregar */
    }
    setOculto(true);
  }

  return (
    <section
      aria-labelledby="primeiros-passos"
      className="mb-7 overflow-hidden rounded-3xl bg-folha ring-1 ring-linha"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5 pb-4 sm:px-6">
        <div>
          <p className="text-sm font-semibold text-nevoa">
            {prontos.length} de {passos.length} prontos
          </p>
          <h2 id="primeiros-passos" className="mt-0.5 text-[1.35rem] font-semibold tracking-tight">
            Primeiros passos
          </h2>
          <p className="mt-1 max-w-[62ch] text-[0.95rem] text-nevoa">
            O que falta para a clínica começar a encher a agenda pelo TagClin. Cada passo se marca
            sozinho quando fica pronto.
          </p>
        </div>
        <button
          type="button"
          onClick={ocultar}
          className="text-sm font-semibold text-nevoa underline-offset-4 hover:text-tinta hover:underline"
        >
          Ocultar
        </button>
      </div>
      <div
        className="h-1.5 bg-linha"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={passos.length}
        aria-valuenow={prontos.length}
        aria-label="Passos prontos"
      >
        <div
          className="h-full bg-ambar transition-[width] duration-500"
          style={{ width: `${(prontos.length / passos.length) * 100}%` }}
        />
      </div>
      <div className="px-5 pt-5 pb-5 sm:px-6">
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {pendentes.map((p) => {
            const info = PASSOS[p.id]!;
            const atual = p.id === proximo.id;
            return (
              <li
                key={p.id}
                className={`flex flex-col rounded-2xl p-4 ${
                  atual ? 'bg-petroleo-escuro text-white' : 'bg-porcelana ring-1 ring-linha'
                }`}
              >
                <p className="text-xs font-semibold opacity-60">Passo {passos.indexOf(p) + 1}</p>
                <p className="mt-0.5 font-semibold">{info.titulo}</p>
                <p className={`mt-1 flex-1 text-sm ${atual ? 'text-white/70' : 'text-nevoa'}`}>
                  {info.texto}
                </p>
                <a
                  href={info.href}
                  className={`mt-3 inline-flex h-9 w-fit items-center rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                    atual
                      ? 'bg-ambar text-tinta hover:brightness-105'
                      : 'ring-1 ring-linha hover:ring-petroleo/40'
                  }`}
                >
                  {info.acao}
                </a>
              </li>
            );
          })}
        </ol>
        {prontos.length ? (
          <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label="Passos prontos">
            {prontos.map((p) => (
              <li
                key={p.id}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ok-fundo pr-3 pl-2 text-sm font-medium text-ok"
              >
                <svg
                  viewBox="0 0 16 16"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {PASSOS[p.id]!.titulo}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
