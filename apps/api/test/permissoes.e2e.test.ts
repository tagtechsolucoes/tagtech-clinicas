import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createDb, type DbHandle } from '@tagtech/db';
import { addDays, localClock, weekdayOf, zonedToUtc } from '@tagtech/domain';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OWNER_URL } from '../../../packages/db/test/urls';
import { cookieFrom, createTestApp, deleteAccounts, signupAccount, type Account } from './helpers';

let app: NestFastifyApplication;
let owner: DbHandle;
let a: Account;
const createdUsers: string[] = [];

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
const call = (cookie: string, method: Method, url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });
const dono = (method: Method, url: string, payload?: object) =>
  call(a.cookie, method, url, payload);

const TZ = 'America/Recife';
const base = addDays(localClock(new Date(), TZ).ymd, 7);
const monday = addDays(base, (8 - weekdayOf(base)) % 7);
const at = (hhmm: string) =>
  zonedToUtc(monday, Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)), TZ).toISOString();

async function joinAs(role: string, name: string) {
  const invite = (await dono('POST', '/team/invites', { name, role })).json();
  const res = await app.inject({
    method: 'POST',
    url: `/invites/${invite.token}/accept`,
    payload: {
      name,
      email: `${name.toLowerCase()}-${Date.now()}@teste.tagtech`,
      password: 'senha-bem-comprida-123',
    },
  });
  expect(res.statusCode).toBe(201);
  createdUsers.push(res.json().userId);
  const members = (await dono('GET', '/team')).json().members as Array<{
    membershipId: string;
    name: string;
  }>;
  return {
    cookie: cookieFrom(res.headers['set-cookie']),
    membershipId: members.find((m) => m.name === name)!.membershipId,
  };
}

let recepcao: { cookie: string; membershipId: string };
let medico: { cookie: string; membershipId: string };
let pacienteDele: string;
let pacienteOutro: string;

beforeAll(async () => {
  owner = createDb(OWNER_URL, { max: 2 });
  app = await createTestApp();
  a = await signupAccount(app, 'Permissoes');
  recepcao = await joinAs('reception', 'Rita');
  medico = await joinAs('professional', 'Davi');
  const davi = (await dono('POST', '/professionals', { name: 'Dr. Davi' })).json();
  await dono('PATCH', `/professionals/${davi.id}`, { membershipId: medico.membershipId });
  const outra = (await dono('POST', '/professionals', { name: 'Dra. Eva' })).json();
  for (const p of [davi, outra]) {
    await dono('PUT', `/professionals/${p.id}/hours`, [
      { unitId: a.unitId, weekday: 1, start: 480, end: 720 },
    ]);
  }
  const servico = (
    await dono('POST', '/services', {
      name: 'Consulta',
      durationMinutes: 30,
      priceCents: 10000,
      professionalIds: [davi.id, outra.id],
    })
  ).json();
  const marcar = async (pro: string, nome: string, fone: string) =>
    (
      await dono('POST', '/appointments', {
        patient: { name: nome, phone: fone },
        serviceId: servico.id,
        professionalId: pro,
        startsAt: at('09:00'),
      })
    ).json();
  pacienteDele = (await marcar(davi.id, 'Paulo Dele', '81988880001')).patient.id;
  pacienteOutro = (await marcar(outra.id, 'Olga Outra', '81988880002')).patient.id;
});

afterAll(async () => {
  for (const id of createdUsers) await owner.db.execute(sql`delete from users where id = ${id}`);
  await deleteAccounts(owner.db, [a]);
  await app?.close();
  await owner.close();
});

describe('permissões por colaborador', () => {
  it('recepção vê financeiro e estoque por padrão; o dono tira e a API recusa', async () => {
    expect((await call(recepcao.cookie, 'GET', '/finance/charges')).statusCode).toBe(200);
    const r = await dono('PUT', `/team/members/${recepcao.membershipId}/permissions`, {
      finance: false,
      stock: false,
    });
    expect(r.statusCode).toBe(204);
    expect((await call(recepcao.cookie, 'GET', '/finance/charges')).statusCode).toBe(403);
    expect((await call(recepcao.cookie, 'GET', `/finance/cashbox?day=${monday}`)).statusCode).toBe(
      403,
    );
    expect((await call(recepcao.cookie, 'GET', '/stock')).statusCode).toBe(403);
    // A cobrança de um paciente, no atendimento, continua.
    expect(
      (await call(recepcao.cookie, 'GET', `/finance/charges?patientId=${pacienteDele}`)).statusCode,
    ).toBe(200);
    const eu = (await call(recepcao.cookie, 'GET', '/auth/me')).json();
    expect(JSON.stringify(eu)).toContain('"finance":false');
  });

  it('profissional com "só a própria agenda" vê só os atendimentos dele', async () => {
    const agenda = async () =>
      (
        (
          await call(
            medico.cookie,
            'GET',
            `/agenda?from=${at('00:00')}&to=${new Date(Date.parse(at('23:59'))).toISOString()}`,
          )
        ).json() as { appointments: Array<{ patient: { id: string } }> }
      ).appointments.map((x) => x.patient.id);
    expect(await agenda()).toHaveLength(2);
    await dono('PUT', `/team/members/${medico.membershipId}/permissions`, { ownAgenda: true });
    expect(await agenda()).toEqual([pacienteDele]);
    expect((await call(medico.cookie, 'GET', `/patients/${pacienteOutro}`)).statusCode).toBe(404);
    expect((await call(medico.cookie, 'GET', `/patients/${pacienteDele}`)).statusCode).toBe(200);
  });

  it('permissão de outro papel é ignorada; só dono e gerente mudam', async () => {
    await dono('PUT', `/team/members/${recepcao.membershipId}/permissions`, { ownAgenda: true });
    const membro = (await dono('GET', '/team'))
      .json()
      .members.find((m: { membershipId: string }) => m.membershipId === recepcao.membershipId);
    expect(membro.permissions).toEqual({ finance: false, stock: false });
    expect(
      (
        await call(recepcao.cookie, 'PUT', `/team/members/${medico.membershipId}/permissions`, {
          ownAgenda: false,
        })
      ).statusCode,
    ).toBe(403);
  });

  it('primeiros passos: a clínica nova vê o que falta', async () => {
    const r = (await dono('GET', '/clinic/onboarding')).json() as {
      steps: Array<{ id: string; done: boolean }>;
    };
    expect(Object.fromEntries(r.steps.map((s) => [s.id, s.done]))).toEqual({
      clinica: false,
      horarios: true,
      servicos: false,
      pacientes: false,
      whatsapp: false,
      site: false,
    });
    expect((await call(recepcao.cookie, 'GET', '/clinic/onboarding')).statusCode).toBe(403);
  });
});
