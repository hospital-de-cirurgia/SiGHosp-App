# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

Equipe do hospital, com conta institucional. Quem avalia preenche e revisa formulários no plantão. Quem acompanha qualidade lê os painéis e indicadores. A mesma pessoa pode ter um ou os dois acessos, conforme os módulos liberados na conta.

## Product Purpose

Levar ao telefone e ao tablet o preenchimento de formulários e a leitura dos painéis do hospital. O sucesso é a equipe registrar, retomar e revisar avaliações, e a gestão consultar os indicadores, sem depender do computador.

## Positioning

O aplicativo móvel do SIGHosp para o trabalho de campo do hospital: avaliações de formulários e leitura dos dashboards já usados na instituição, com a conta e as permissões do sistema.

## Operating Context

Uso em telefone e tablet, no Android e no iOS, durante o turno. A pessoa entra com usuário institucional, escolhe um módulo liberado e trabalha com dados do hospital: avaliações, rascunhos, formulários, setores e painéis. Há atualização obrigatória do aplicativo quando a versão instalada deixa de ser aceita.

## Capabilities and Constraints

- Módulos que este aplicativo abre: Formulários e Dashboards.
- Formulários: visão geral, avaliações, rascunhos, modelos, resposta e edição, conforme permissão.
- Dashboards: lista de painéis e leitura de indicadores do hospital.
- Permissões vêm da conta. Administrador passa em todas as checagens do app.
- Textos da interface em pt-BR.
- Em aberto: o aplicativo não documenta um modo offline completo; o trabalho futuro não deve inventar esse comportamento.

## Brand Commitments

- Nome: SIGHosp.
- Login com conta institucional.
- Paleta 60-30-10 confirmada: 60% `#FFFFFF`, 30% `#10182B`, 10% `#0066CC` (azul clínico no claro, texto branco) com `#38BDF8` sobre `navy`.
- Marca em `assets/`: logo e arte de login do SIGHosp.

## Evidence on Hand

- Telas e fluxos no código em `src/screens/`.
- Sistema visual registrado em `DESIGN.md`.
- Não há depoimentos, métricas públicas nem estudos de caso. Não fabricar.

## Product Principles

- A tarefa do plantão vem antes da ornamentação: ver o dia, retomar rascunho e abrir a avaliação.
- Cada pessoa vê só os módulos e as ações que a conta libera.
- O telefone e o tablet são os dois lugares de uso, não um layout esticado do outro.
- Dado clínico permanece como foi registrado: nome, setor, atendimento e leito.
- Falha de rede ou de permissão diz o que aconteceu e o que fazer em seguida.

## Accessibility & Inclusion

Uso hospitalar com leitura à distância de braço no tablet. O texto precisa continuar legível com a fonte do sistema aumentada. Nenhum padrão formal além disso foi confirmado.
