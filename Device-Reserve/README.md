# 💻 Device-Reserve — Plataforma de Gerenciamento e Empréstimo de Equipamentos

![Versão](https://img.shields.io/badge/versão-2.0-4f46e5?style=for-the-badge)
![Stack](https://img.shields.io/badge/Stack-JavaScript%20ES6%20%2B%20HTML5%20%2B%20CSS3-059669?style=for-the-badge)
![PWA](https://img.shields.io/badge/PWA-Instalável%20(Mobile%20%26%20Desktop)-7c3aed?style=for-the-badge)
![Licença](https://img.shields.io/badge/Licença-MIT-f59e0b?style=for-the-badge)

O **Device-Reserve** nasceu de uma necessidade real na rotina de suporte e infraestrutura de TI: organizar o empréstimo diário de **Notebooks e Tablets** por faixa de horário sem depender de planilhas compartilhadas, cadernos de protocolo ou mensagens soltas no WhatsApp.

A plataforma conecta quem precisa reservar os equipamentos (professores, coordenadores ou colaboradores) com a equipe técnica responsável pela separação, conferência física e manutenção da frota.

---

## 🎯 O que o sistema resolve na prática

1. **Fim dos conflitos de horário (Overbooking)**: O saldo de Notebooks e Tablets é calculado individualmente para cada aula/horário (`07:00 às 18:00`). Se uma turma já reservou 15 notebooks das 08h às 10h, o próximo solicitante vê imediatamente quantos aparelhos restam naquele período.
2. **Controle físico de saída e devolução (ITSM)**: Na hora de entregar ou receber os equipamentos, a equipe de TI registra de qual armário/carrinho os aparelhos saíram, confere carregadores e baterias e, caso algum equipamento volte com defeito, envia direto para a fila de **Manutenção** — abatendo automaticamente do estoque disponível.
3. **Gestão de Equipe e Níveis de Acesso (`TI 1`, `TI 2` e `STI`)**:
   - **TI 1 e TI 2 (Operação Local)**: Acessam a fila de aprovações, checklists de entrega/devolução e indicadores da unidade.
   - **STI (Super TI)**: Perfil de governança que gerencia as credenciais individuais de `TI 1` e `TI 2`, ativa ou suspende contas, define permissões operacionais (aprovar, entregar ou excluir pedidos) e cria links isolados para novas unidades (`?unidade=...`).
4. **Visão de Dados (BI & Analytics)**: Painel com mapa de calor por faixa horária, taxa de atendimento, saúde da frota e ranking de utilização por setor/disciplina.

---

## ✨ Funcionalidades Principais

- **Agendamento em 3 passos**: Escolha da data no mini-calendário, seleção de múltiplos horários (`07h às 18h`) e definição da quantidade de Notebooks e/ou Tablets (com suporte a pedidos mistos e agendamentos recorrentes por semana).
- **Assinatura Digital na Retirada (`<canvas>` Touch & Mouse)**: No momento da entrega física pela TI, o solicitante assina diretamente na tela (celular, tablet ou PC) e a assinatura fica gravada no **Comprovante Digital com QR Code**.
- **Ciclo Completo de Manutenção (Entrada e Alta de Reparo)**: Equipamentos devolvidos com avaria entram automaticamente na fila de manutenção, e a TI conta com um painel dedicado (`🔧 Manutenção & Reparos`) para registrar o laudo de conserto e devolver o ativo ao estoque disponível.
- **Command Palette (`Ctrl + K`)**: Busca global instantânea por código de reserva (`#REQ-1001`), nome do professor ou execução rápida de comandos do sistema via teclado.
- **Tour Guiado Interativo**: Modo de apresentação em 4 passos pensato para visitantes e recrutadores explorarem os recursos técnicos da plataforma em poucos segundos.
- **Sincronização em tempo real**: Atualização automática entre computadores e celulares via `BroadcastChannel` e endpoint `/api/sync`, com mesclagem inteligente por ID (`Smart Merge`).
- **Isolamento por Unidade via Link (`?unidade=slug`)**: Permite atender múltiplas escolas, campi ou filiais na mesma estrutura, mantendo o estoque e a fila de cada unidade separados por URL.
- **Interface Responsiva + Modo Escuro**: Layout adaptado para uso tanto no monitor da TI quanto no celular do professor.

---

## 🗂️ Estrutura do Projeto

```text
Device-Reserve/
├── index.html          # Estrutura principal da aplicação e modais
├── manifest.json       # Configuração PWA para instalação mobile/desktop
├── sw.js               # Service Worker (estratégia network-first)
├── server.ps1          # Servidor local em PowerShell com API /api/sync
├── api/
│   └── sync.js         # Função serverless para deploy em nuvem (Vercel)
├── css/
│   ├── main.css        # Variáveis de tema, layout lateral e responsividade
│   ├── components.css  # Botões, cards, tabelas, modais e notificações
│   └── calendar.css    # Grade de agenda diária, visão mensal e seletores
└── js/
    ├── app.js          # Controlador principal, autenticação e fluxos de tela
    ├── state.js        # Estado da aplicação, unidades e persistência
    ├── inventory.js    # Cálculo de estoque disponível por horário
    ├── requests.js     # Formulário de reserva em 3 passos e rastreamento
    ├── calendar.js     # Renderização da agenda e calendário mensal
    ├── admin.js        # Fila de atendimento da TI, auditoria e exportações
    ├── superadmin.js   # Painel exclusivo STI (gestão de usuários e unidades)
    ├── analytics.js    # Indicadores de uso e mapa de calor por horário
    ├── notifications.js# Alertas sonoros (Web Audio API) e notificações
    └── cloud-sync.js   # Comunicação em tempo real com o servidor
```

---

## 🚀 Como executar localmente

1. No Windows, dê um duplo clique em `iniciar-servidor.bat` ou execute no PowerShell:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\server.ps1 -Port 8081
   ```
2. Abra o navegador em:
   ```text
   http://localhost:8081
   ```

### 🔑 Perfis de Acesso para Teste

Clique no botão **Acesso TI** no canto superior direito:
- **Acesso Rápido (Visitantes / Recrutadores)**: Clique em **"✨ Acesso Rápido Demonstração (1-Clique)"** para explorar o painel.
- **Analistas Locais (`TI 1` ou `TI 2`)**: Senha padrão `admin` (pode ser alterada individualmente pelo STI).
- **Super TI (`STI`)**: Libera as abas exclusivas **Gerenciar Usuários (TI)** e **Governança & Unidades**.

---

## 💼 Texto sugerido para publicação no LinkedIn

> 🚀 **Transformando uma dor real da rotina de TI em software: conheça o Device-Reserve!**
>
> Quem trabalha com Suporte e Infraestrutura de TI em instituições de ensino ou empresas sabe o desafio que é controlar o empréstimo diário de dezenas de Notebooks e Tablets entre vários horários e turmas sem gerar conflito de agenda ou perder o rastreio físico dos aparelhos.
>
> Para resolver esse fluxo de ponta a ponta, desenvolvi o **Device-Reserve** — uma plataforma web completa para gerenciamento e empréstimo de equipamentos.
>
> 🔧 **O que implementei no projeto:**
> - **Controle de estoque por faixa horária (07h às 18h)**: cálculo em tempo real que impede reservas duplicadas acima da capacidade disponível.
> - **Checklist ITSM + Assinatura Digital na Tela (`<canvas>`)**: conferência física na retirada com assinatura touch/mouse estampada automaticamente no Comprovante Digital com QR Code.
> - **Gestão completa de Manutenção (Baixa e Alta de Ativos)**: envio automático de aparelhos avariados para manutenção na devolução e módulo de alta técnica após o reparo.
> - **Command Palette (`Ctrl + K`) & Tour Interativo**: busca global instantânea de reservas e atalhos de produtividade no teclado.
> - **Hierarquia de acessos (TI 1, TI 2 e STI)**: painel administrativo com gestão de usuários, permissões granulares, trilha de auditoria e suporte a múltiplas unidades por link dedicado.
> - **BI & Analytics integrado**: mapa de calor dos horários de pico, saúde da frota e relatórios exportáveis em CSV/JSON.
> - **100% Vanilla JavaScript (ES6 Modules), HTML5 e CSS3**: aplicação leve, responsiva para celular e instalável como PWA.
>
> Feedbacks e conexões com outros profissionais de TI e Desenvolvimento são muito bem-vindos! 👇
>
> `#TecnologiaDaInformacao` `#DesenvolvimentoWeb` `#JavaScript` `#ITSM` `#GestaoDeAtivos` `#FrontEnd` `#SuporteTI`
