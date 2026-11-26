// Gerenciamento de estado, isolamento por unidade (?unidade=...) e persistência local/remota

import { CloudSync } from './cloud-sync.js';

const STORAGE_KEYS = {
  TENANTS: 'devicereserve_tenants_v4',
  ACTIVE_TENANT: 'devicereserve_active_tenant_v4',
  INVENTORY: 'devicereserve_inventory_v4',
  REQUESTS: 'devicereserve_requests_v4',
  SETTINGS: 'devicereserve_settings_v4',
  LOGS: 'devicereserve_audit_logs_v4',
  THEME: 'devicereserve_theme'
};

// Standard Operational Periods from 07:00 to 18:00
export const SCHOOL_PERIODS = [
  { id: 'h07', shift: 'morning', label: '07:00 - 08:00', shortLabel: '07h-08h', desc: '1º Horário (Manhã)' },
  { id: 'h08', shift: 'morning', label: '08:00 - 09:00', shortLabel: '08h-09h', desc: '2º Horário (Manhã)' },
  { id: 'h09', shift: 'morning', label: '09:00 - 10:00', shortLabel: '09h-10h', desc: '3º Horário (Manhã)' },
  { id: 'h10', shift: 'morning', label: '10:00 - 11:00', shortLabel: '10h-11h', desc: '4º Horário (Manhã)' },
  { id: 'h11', shift: 'morning', label: '11:00 - 12:00', shortLabel: '11h-12h', desc: '5º Horário (Manhã)' },
  { id: 'h12', shift: 'afternoon', label: '12:00 - 13:00', shortLabel: '12h-13h', desc: 'Intervalo / Plantão' },
  { id: 'h13', shift: 'afternoon', label: '13:00 - 14:00', shortLabel: '13h-14h', desc: '1º Horário (Tarde)' },
  { id: 'h14', shift: 'afternoon', label: '14:00 - 15:00', shortLabel: '14h-15h', desc: '2º Horário (Tarde)' },
  { id: 'h15', shift: 'afternoon', label: '15:00 - 16:00', shortLabel: '15h-16h', desc: '3º Horário (Tarde)' },
  { id: 'h16', shift: 'afternoon', label: '16:00 - 17:00', shortLabel: '16h-17h', desc: '4º Horário (Tarde)' },
  { id: 'h17', shift: 'afternoon', label: '17:00 - 18:00', shortLabel: '17h-18h', desc: '5º Horário (Tarde)' }
];

export const STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  IN_USE: 'in_use',
  RETURNED: 'returned'
};

export const STATUS_LABELS = {
  [STATUS.PENDING]: { label: 'Pendente', class: 'badge-pending', icon: 'clock' },
  [STATUS.APPROVED]: { label: 'Aprovado', class: 'badge-approved', icon: 'check-circle' },
  [STATUS.REJECTED]: { label: 'Recusado', class: 'badge-rejected', icon: 'x-circle' },
  [STATUS.IN_USE]: { label: 'Em Uso', class: 'badge-inuse', icon: 'play' },
  [STATUS.RETURNED]: { label: 'Devolvido', class: 'badge-returned', icon: 'archive' }
};

const DEFAULT_INVENTORY = {
  notebooks: {
    total: 30,
    name: 'Notebooks Corporativos / Educacionais (Rack 01 & 02)',
    model: 'Core i5 / 16GB RAM / SSD 512GB / Win11 Pro',
    available: 30,
    maintenance: 0
  },
  tablets: {
    total: 20,
    name: 'Tablets Mobile Lab (Carrinho de Recarga 01)',
    model: '10.5 polegadas com case de proteção',
    available: 20,
    maintenance: 0
  }
};

export function formatDateISO(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function ensureWeekday(date) {
  const d = new Date(date);
  const day = d.getDay();
  if (day === 6) d.setDate(d.getDate() + 2);
  else if (day === 0) d.setDate(d.getDate() + 1);
  return d;
}

function generateInitialRequests() {
  const baseDate = ensureWeekday(new Date());
  const dToday = formatDateISO(baseDate);
  const dTomorrow = formatDateISO(ensureWeekday(addDays(baseDate, 1)));
  const dDayAfter = formatDateISO(ensureWeekday(addDays(baseDate, 2)));
  const dYesterday = formatDateISO(ensureWeekday(addDays(baseDate, -1)));

  return [
    {
      id: 'REQ-1001',
      teacherName: 'Profª Mariana Souza',
      email: 'mariana.souza@instituicao.com.br',
      phone: '(11) 98765-4321',
      discipline: 'Tecnologia & Inovação',
      gradeClass: 'Lab 03 / Turma A',
      deviceType: 'notebooks',
      notebooksQuantity: 12,
      tabletsQuantity: 0,
      quantity: 12,
      date: dToday,
      periods: ['h08', 'h09'],
      periodLabels: ['08:00 - 09:00', '09:00 - 10:00'],
      purpose: 'Workshop prático de análise de dados e pesquisa aplicada em nuvem.',
      status: STATUS.APPROVED,
      isRecurring: false,
      recurrentGroupId: null,
      notes: 'Solicitou também régua de energia extra.',
      createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 12).toISOString(),
      approvedBy: 'TI 1',
      pickupNotes: null,
      returnNotes: null
    },
    {
      id: 'REQ-1002',
      teacherName: 'Prof. Lucas Mendes',
      email: 'lucas.mendes@instituicao.com.br',
      phone: '(11) 97654-3210',
      discipline: 'Ciências & Biotecnologia',
      gradeClass: 'Auditório B / 9º Ano',
      deviceType: 'both',
      notebooksQuantity: 8,
      tabletsQuantity: 10,
      quantity: 18,
      date: dToday,
      periods: ['h09', 'h10'],
      periodLabels: ['09:00 - 10:00', '10:00 - 11:00'],
      purpose: 'Simulação interativa 3D em tablets e preenchimento de relatório compartilhado em notebooks.',
      status: STATUS.IN_USE,
      isRecurring: false,
      recurrentGroupId: null,
      notes: 'Aparelhos 100% carregados.',
      createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 2).toISOString(),
      approvedBy: 'TI 1',
      cabinetUsed: 'Rack 01 + Carrinho 01',
      pickupChecklist: { charged: true, chargersIncluded: true, physicalCheck: true },
      pickupNotes: 'Retirado às 08:55 pelo solicitante. Acompanha 2 fontes extras.',
      signatureDataUrl: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='60' viewBox='0 0 220 60'><path d='M18,42 C35,12 52,48 68,26 C82,10 92,44 114,30 C135,18 152,38 198,22' fill='none' stroke='%231e40af' stroke-width='2.6' stroke-linecap='round'/></svg>",
      returnNotes: null
    },
    {
      id: 'REQ-1003',
      teacherName: 'Prof. Rodrigo Tavares',
      email: 'rodrigo.tavares@instituicao.com.br',
      phone: '(11) 96543-2109',
      discipline: 'Estatística & Matemática Aplicada',
      gradeClass: '1º Semestre / Sala 12',
      deviceType: 'notebooks',
      notebooksQuantity: 15,
      tabletsQuantity: 0,
      quantity: 15,
      date: dTomorrow,
      periods: ['h14', 'h15'],
      periodLabels: ['14:00 - 15:00', '15:00 - 16:00'],
      purpose: 'Modelagem de gráficos estatísticos e dashboards dinâmicos.',
      status: STATUS.PENDING,
      isRecurring: true,
      recurrentPattern: 'weekly',
      recurrentWeeks: 4,
      recurrentGroupId: 'REC-STAT-2026',
      notes: 'Agendamento recorrente para as próximas 4 semanas.',
      createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 3).toISOString(),
      approvedBy: null,
      pickupNotes: null,
      returnNotes: null
    },
    {
      id: 'REQ-1004',
      teacherName: 'Profª Beatriz Lima',
      email: 'beatriz.lima@instituicao.com.br',
      phone: '(11) 95432-1098',
      discipline: 'Comunicação & Idiomas',
      gradeClass: 'Sala Multimídia 04',
      deviceType: 'tablets',
      notebooksQuantity: 0,
      tabletsQuantity: 14,
      quantity: 14,
      date: dDayAfter,
      periods: ['h07', 'h08'],
      periodLabels: ['07:00 - 08:00', '08:00 - 09:00'],
      purpose: 'Atividade de conversação e laboratório de áudio interativo.',
      status: STATUS.PENDING,
      isRecurring: false,
      recurrentGroupId: null,
      notes: '',
      createdAt: new Date(Date.now() - 3600000 * 1).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 1).toISOString(),
      approvedBy: null,
      pickupNotes: null,
      returnNotes: null
    },
    {
      id: 'REQ-1005',
      teacherName: 'Profª Camila Rocha',
      email: 'camila.rocha@instituicao.com.br',
      phone: '(11) 99123-4567',
      discipline: 'Robótica & Engenharia de Software',
      gradeClass: 'Lab Maker 01',
      deviceType: 'both',
      notebooksQuantity: 10,
      tabletsQuantity: 8,
      quantity: 18,
      date: dYesterday,
      periods: ['h10', 'h11'],
      periodLabels: ['10:00 - 11:00', '11:00 - 12:00'],
      purpose: 'Programação de controladores IoT e painel mobile de telemetria.',
      status: STATUS.RETURNED,
      isRecurring: false,
      recurrentGroupId: null,
      notes: 'Concluído sem pendências.',
      createdAt: new Date(Date.now() - 3600000 * 48).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 22).toISOString(),
      approvedBy: 'TI 2',
      cabinetUsed: 'Rack 02',
      pickupNotes: 'Entregue às 09:55.',
      signatureDataUrl: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='60' viewBox='0 0 220 60'><path d='M22,38 C40,14 60,42 84,22 C105,8 124,42 150,28 C168,18 184,34 202,20' fill='none' stroke='%231e40af' stroke-width='2.6' stroke-linecap='round'/></svg>",
      returnNotes: 'Devolvido às 12:05. Todos os 18 aparelhos e cabos conferidos OK.'
    },
    {
      id: 'REQ-1006',
      teacherName: 'Prof. Felipe Brandão',
      email: 'felipe.brandao@instituicao.com.br',
      phone: '(11) 94321-0987',
      discipline: 'Física Experimental',
      gradeClass: 'Bloco C / Sala 08',
      deviceType: 'notebooks',
      notebooksQuantity: 20,
      tabletsQuantity: 0,
      quantity: 20,
      date: dTomorrow,
      periods: ['h07'],
      periodLabels: ['07:00 - 08:00'],
      purpose: 'Simulador PhET Colorado sobre Eletromagnetismo.',
      status: STATUS.REJECTED,
      isRecurring: false,
      recurrentGroupId: null,
      notes: 'Necessita dos aparelhos com suite de simulação atualizada.',
      createdAt: new Date(Date.now() - 3600000 * 36).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 20).toISOString(),
      approvedBy: 'TI 1',
      rejectionReason: 'Janela de atualização preventiva de imagens no Rack 02 neste horário. Sugerimos reagendar para o 3º horário.',
      pickupNotes: null,
      returnNotes: null
    }
  ];
}

function generateInitialLogs() {
  return [
    {
      id: 'LOG-101',
      timestamp: new Date(Date.now() - 3600000 * 22).toISOString(),
      actor: 'TI 2',
      action: 'Devolução Conferida',
      category: 'return',
      details: 'Pedido #REQ-1005 (Profª Camila Rocha) devolvido com 100% de integridade física.'
    },
    {
      id: 'LOG-102',
      timestamp: new Date(Date.now() - 3600000 * 12).toISOString(),
      actor: 'TI 1',
      action: 'Reserva Aprovada',
      category: 'approve',
      details: 'Pedido #REQ-1001 (Profª Mariana Souza - 12 Notebooks) aprovado.'
    },
    {
      id: 'LOG-103',
      timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
      actor: 'TI 1',
      action: 'Entrega Física (Checklist)',
      category: 'handover',
      details: 'Pedido #REQ-1002 entregue ao Prof. Lucas Mendes (8 Notebooks + 10 Tablets).'
    }
  ];
}

// Rede inicial de unidades para demonstração multi-escola
function generateDefaultTenants() {
  const baseDate = ensureWeekday(new Date());
  const dToday = formatDateISO(baseDate);
  const dTomorrow = formatDateISO(ensureWeekday(addDays(baseDate, 1)));

  return {
    'matriz': {
      id: 'matriz',
      name: 'Device-Reserve (Unidade Matriz)',
      city: 'Campus Central • Sede',
      status: 'online',
      inventory: JSON.parse(JSON.stringify(DEFAULT_INVENTORY)),
      requests: generateInitialRequests(),
      logs: generateInitialLogs(),
      settings: {
        schoolName: 'Device-Reserve',
        department: 'Plataforma de Gerenciamento e Empréstimo de Equipamentos',
        adminPassword: 'admin',
        stiPassword: 'Pow0945@',
        allowOverbookingWarning: true,
        demoModeMaskPhones: false,
        techTeam: [
          {
            id: 'tech1',
            name: 'TI 1',
            role: 'Suporte Operacional',
            password: 'admin',
            active: true,
            phone: '5511999990101',
            displayPhone: '(11) 99999-0101',
            permissions: { canApprove: true, canHandover: true, canDelete: true }
          },
          {
            id: 'tech2',
            name: 'TI 2',
            role: 'Infraestrutura & Ativos',
            password: 'admin',
            active: true,
            phone: '5511999990202',
            displayPhone: '(11) 99999-0202',
            permissions: { canApprove: true, canHandover: true, canDelete: true }
          }
        ],
        notifications: {
          browserPush: true,
          soundChime: true,
          whatsappNumber: '',
          notifyEmail: 'ti@instituicao.com.br'
        }
      },
      lastSyncAt: Date.now()
    },
    'colegio-alfa': {
      id: 'colegio-alfa',
      name: 'Unidade 02 (Campus Norte)',
      city: 'Asa Norte • Unidade 02',
      status: 'warning',
      inventory: {
        notebooks: { total: 24, available: 21, maintenance: 3, name: 'Notebooks Lenovo ThinkPad', model: 'Core i5 / 8GB' },
        tablets: { total: 18, available: 18, maintenance: 0, name: 'Tablets Samsung Tab A9', model: '10.5 pol' }
      },
      requests: [
        {
          id: 'REQ-2001',
          teacherName: 'Prof. Ricardo Almeida',
          email: 'ricardo.almeida@colegioalfa.edu.br',
          phone: '(11) 98811-2233',
          discipline: 'Química Orgânica',
          gradeClass: '2º Ano EM - Turma A',
          deviceType: 'notebooks',
          notebooksQuantity: 14,
          tabletsQuantity: 0,
          quantity: 14,
          date: dToday,
          periods: ['h08', 'h09'],
          periodLabels: ['08:00 - 09:00', '09:00 - 10:00'],
          purpose: 'Modelagem molecular 3D com alunos.',
          status: STATUS.IN_USE,
          approvedBy: 'Lucas Rocha (TI Norte)',
          cabinetUsed: 'Armário 01 (Norte)',
          pickupNotes: 'Entregue às 07:55.',
          createdAt: new Date(Date.now() - 3600000 * 6).toISOString(),
          updatedAt: new Date(Date.now() - 3600000 * 2).toISOString()
        },
        {
          id: 'REQ-2002',
          teacherName: 'Profª Helena Castro',
          email: 'helena.castro@colegioalfa.edu.br',
          phone: '(11) 98844-5566',
          discipline: 'Língua Portuguesa & Redação',
          gradeClass: '9º Ano B',
          deviceType: 'tablets',
          notebooksQuantity: 0,
          tabletsQuantity: 12,
          quantity: 12,
          date: dTomorrow,
          periods: ['h10', 'h11'],
          periodLabels: ['10:00 - 11:00', '11:00 - 12:00'],
          purpose: 'Plataforma digital de leitura e produção textual.',
          status: STATUS.PENDING,
          createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
          updatedAt: new Date(Date.now() - 3600000 * 4).toISOString()
        }
      ],
      logs: [
        {
          id: 'LOG-201',
          timestamp: new Date(Date.now() - 3600000 * 3).toISOString(),
          actor: 'Lucas Rocha (TI Norte)',
          action: 'Avaria / Manutenção Registrada',
          category: 'maintenance',
          details: '3 Notebooks separados para manutenção preventiva de bateria e teclado.'
        }
      ],
      settings: {
        schoolName: 'Device-Reserve',
        department: 'Plataforma de Gerenciamento e Empréstimo de Equipamentos',
        adminPassword: 'alfa',
        allowOverbookingWarning: true,
        demoModeMaskPhones: false,
        techTeam: [
          { id: 'tech1', name: 'Lucas Rocha (TI Norte)', phone: '5511999990303', displayPhone: '(11) 99999-0303' },
          { id: 'tech2', name: 'Fernanda Dias (Suporte)', phone: '5511999990404', displayPhone: '(11) 99999-0404' }
        ],
        notifications: {
          browserPush: true,
          soundChime: true,
          whatsappNumber: '',
          notifyEmail: 'ti.norte@colegioalfa.edu.br'
        }
      },
      lastSyncAt: Date.now()
    },
    'instituto-sul': {
      id: 'instituto-sul',
      name: 'Unidade 03 (Campus Sul)',
      city: 'Zona Sul • Unidade 03',
      status: 'online',
      inventory: {
        notebooks: { total: 18, available: 18, maintenance: 0, name: 'Notebooks Dell Latitude', model: 'Core i5 / 16GB' },
        tablets: { total: 16, available: 15, maintenance: 1, name: 'iPads Educacionais', model: '10ª Geração' }
      },
      requests: [
        {
          id: 'REQ-3001',
          teacherName: 'Prof. André Vasconcelos',
          email: 'andre.v@institutotech.edu.br',
          phone: '(11) 97711-8899',
          discipline: 'Programação Front-End',
          gradeClass: '1º Ano Técnico',
          deviceType: 'notebooks',
          notebooksQuantity: 15,
          tabletsQuantity: 0,
          quantity: 15,
          date: dToday,
          periods: ['h14', 'h15'],
          periodLabels: ['14:00 - 15:00', '15:00 - 16:00'],
          purpose: 'Prática de HTML, CSS e JavaScript em sala.',
          status: STATUS.APPROVED,
          approvedBy: 'Gabriel Martins (TI Sul)',
          createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
          updatedAt: new Date(Date.now() - 3600000 * 5).toISOString()
        }
      ],
      logs: [
        {
          id: 'LOG-301',
          timestamp: new Date(Date.now() - 3600000 * 5).toISOString(),
          actor: 'Gabriel Martins (TI Sul)',
          action: 'Reserva Aprovada',
          category: 'approve',
          details: 'Pedido #REQ-3001 (Prof. André Vasconcelos - 15 Notebooks) aprovado.'
        }
      ],
      settings: {
        schoolName: 'Device-Reserve',
        department: 'Plataforma de Gerenciamento e Empréstimo de Equipamentos',
        adminPassword: 'sul',
        allowOverbookingWarning: true,
        demoModeMaskPhones: false,
        techTeam: [
          { id: 'tech1', name: 'Gabriel Martins (TI Sul)', phone: '5511999990505', displayPhone: '(11) 99999-0505' },
          { id: 'tech2', name: 'Rafael Costa (Infra)', phone: '5511999990606', displayPhone: '(11) 99999-0606' }
        ],
        notifications: {
          browserPush: true,
          soundChime: true,
          whatsappNumber: '',
          notifyEmail: 'ti.sul@institutotech.edu.br'
        }
      },
      lastSyncAt: Date.now()
    }
  };
}

export const State = {
  currentTenantId: 'matriz',
  tenants: {},
  inventory: null,
  requests: [],
  logs: [],
  theme: 'light',
  settings: {
    schoolName: 'Device-Reserve',
    department: 'Plataforma de Gerenciamento e Empréstimo de Equipamentos',
    adminPassword: 'admin',
    stiPassword: 'Pow0945@',
    allowOverbookingWarning: true,
    demoModeMaskPhones: false,
    techTeam: [
      {
        id: 'tech1',
        name: 'TI 1',
        role: 'Suporte Operacional',
        password: 'admin',
        active: true,
        phone: '5511999990101',
        displayPhone: '(11) 99999-0101',
        permissions: { canApprove: true, canHandover: true, canDelete: true }
      },
      {
        id: 'tech2',
        name: 'TI 2',
        role: 'Infraestrutura & Ativos',
        password: 'admin',
        active: true,
        phone: '5511999990202',
        displayPhone: '(11) 99999-0202',
        permissions: { canApprove: true, canHandover: true, canDelete: true }
      }
    ],
    notifications: {
      browserPush: true,
      soundChime: true,
      whatsappNumber: '',
      notifyEmail: 'ti@instituicao.com.br'
    }
  },

  adminUsers: [
    { id: 'sti', username: 'sti', name: 'STI', password: 'Pow0945@', role: 'Super TI (Governança Global)', isSuper: true },
    { id: 'ti1', username: 'ti1', name: 'TI 1', password: 'admin', role: 'Suporte Local', isSuper: false },
    { id: 'ti2', username: 'ti2', name: 'TI 2', password: 'admin', role: 'Infraestrutura Local', isSuper: false },
    { id: 'demo', username: 'demo', name: 'Visitante (Demo)', password: 'demo', role: 'Visualização Portfólio', isSuper: false }
  ],
  currentAdminUser: null,
  isAdmin: false,
  isSuperAdmin: false,

  init() {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
    this.setTheme(savedTheme, false);
    document.documentElement.removeAttribute('data-brand');

    // 1. Load Multi-Tenant Dictionary
    const savedTenants = localStorage.getItem(STORAGE_KEYS.TENANTS);
    if (savedTenants) {
      try {
        this.tenants = JSON.parse(savedTenants);
      } catch (e) {
        this.tenants = generateDefaultTenants();
      }
    } else {
      this.tenants = generateDefaultTenants();
      localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(this.tenants));
    }

    // Ensure default tenants exist
    if (!this.tenants || Object.keys(this.tenants).length === 0) {
      this.tenants = generateDefaultTenants();
    }

    // 2. Determine Active Tenant strictly from URL (?unidade= or ?tenant=); default to 'matriz' (Device-Reserve)
    const params = new URLSearchParams(window.location.search);
    const urlTenant = params.get('unidade') || params.get('tenant');

    if (urlTenant && this.tenants[urlTenant]) {
      this.currentTenantId = urlTenant;
    } else {
      this.currentTenantId = 'matriz';
    }

    // Ensure main unit ('matriz') always preserves the official Device-Reserve brand identity
    if (this.tenants['matriz']) {
      this.tenants['matriz'].name = 'Device-Reserve';
      if (this.tenants['matriz'].settings) {
        this.tenants['matriz'].settings.schoolName = 'Device-Reserve';
        this.tenants['matriz'].settings.department = 'Plataforma de Gerenciamento e Empréstimo de Equipamentos';
      }
    }

    this.loadTenantIntoActiveState(this.currentTenantId);

    // 3. Load Admin & Super Admin Session
    this.isAdmin = sessionStorage.getItem('devicereserve_admin_auth') === 'true';
    const savedUserJson = sessionStorage.getItem('devicereserve_admin_user');
    if (savedUserJson) {
      try {
        this.currentAdminUser = JSON.parse(savedUserJson);
        this.isSuperAdmin = !!this.currentAdminUser?.isSuper;
      } catch (e) {
        this.currentAdminUser = this.adminUsers[0];
        this.isSuperAdmin = true;
      }
    } else if (this.isAdmin) {
      this.currentAdminUser = this.adminUsers[0];
      this.isSuperAdmin = true;
    }

    // 4. Connect to Cloud Sync
    CloudSync.init((cloudData, source) => {
      this.handleCloudSyncUpdate(cloudData, source);
    });
  },

  loadTenantIntoActiveState(tenantId) {
    const unit = this.tenants[tenantId];
    if (!unit) return;

    this.currentTenantId = tenantId;
    localStorage.setItem(STORAGE_KEYS.ACTIVE_TENANT, tenantId);

    this.inventory = JSON.parse(JSON.stringify(unit.inventory || DEFAULT_INVENTORY));
    this.requests = JSON.parse(JSON.stringify(unit.requests || []));
    this.logs = JSON.parse(JSON.stringify(unit.logs || []));
    this.settings = JSON.parse(JSON.stringify(unit.settings || this.settings));

    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(this.inventory));
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(this.requests));
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(this.logs));
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.settings));
  },

  syncActiveStateToTenantMap() {
    if (!this.tenants[this.currentTenantId]) {
      this.tenants[this.currentTenantId] = {
        id: this.currentTenantId,
        name: this.settings.schoolName || this.currentTenantId,
        city: 'Unidade Conectada',
        status: 'online'
      };
    }
    const unit = this.tenants[this.currentTenantId];
    unit.name = this.settings.schoolName || unit.name;
    unit.inventory = JSON.parse(JSON.stringify(this.inventory));
    unit.requests = JSON.parse(JSON.stringify(this.requests));
    unit.logs = JSON.parse(JSON.stringify(this.logs));
    unit.settings = JSON.parse(JSON.stringify(this.settings));
    unit.lastSyncAt = Date.now();

    localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(this.tenants));
  },

  switchTenant(tenantId, silent = false) {
    if (!this.tenants[tenantId]) return false;
    // Save current unit changes first
    this.syncActiveStateToTenantMap();
    // Load target unit
    this.loadTenantIntoActiveState(tenantId);

    if (!silent) {
      window.dispatchEvent(new CustomEvent('device-reserve:state-updated', { detail: { source: 'tenant_switch', tenantId } }));
    }
    return true;
  },

  createOrUpdateTenant(tenantData) {
    const slug = (tenantData.id || tenantData.name || 'unidade')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || ('unidade-' + Math.floor(100 + Math.random() * 900));

    const existing = this.tenants[slug] || {};
    const nbTotal = Number(tenantData.notebooksTotal ?? existing.inventory?.notebooks?.total ?? 25);
    const nbMaint = Number(tenantData.notebooksMaint ?? existing.inventory?.notebooks?.maintenance ?? 0);
    const tbTotal = Number(tenantData.tabletsTotal ?? existing.inventory?.tablets?.total ?? 15);
    const tbMaint = Number(tenantData.tabletsMaint ?? existing.inventory?.tablets?.maintenance ?? 0);

    const t1Name = tenantData.tech1Name || existing.settings?.techTeam?.[0]?.name || 'Analista TI 01 (Unidade)';
    const t1Phone = tenantData.tech1Phone || existing.settings?.techTeam?.[0]?.displayPhone || '(11) 99999-0101';
    const t2Name = tenantData.tech2Name || existing.settings?.techTeam?.[1]?.name || 'Analista TI 02 (Unidade)';
    const t2Phone = tenantData.tech2Phone || existing.settings?.techTeam?.[1]?.displayPhone || '(11) 99999-0202';

    const cleanPhone = (val) => {
      const d = (val || '').replace(/\D/g, '');
      return d ? (d.startsWith('55') ? d : '55' + d) : '';
    };

    const newUnit = {
      id: slug,
      name: tenantData.name || existing.name || 'Nova Unidade Escolar',
      city: tenantData.city || existing.city || 'Campus / Filial',
      status: nbMaint > 0 || tbMaint > 0 ? 'warning' : 'online',
      inventory: {
        notebooks: {
          total: nbTotal,
          maintenance: nbMaint,
          available: Math.max(0, nbTotal - nbMaint),
          name: 'Notebooks da Unidade',
          model: 'Portáteis'
        },
        tablets: {
          total: tbTotal,
          maintenance: tbMaint,
          available: Math.max(0, tbTotal - tbMaint),
          name: 'Tablets da Unidade',
          model: 'Mobile'
        }
      },
      requests: existing.requests || [],
      logs: existing.logs || [
        {
          id: 'LOG-' + Math.floor(1000 + Math.random() * 9000),
          timestamp: new Date().toISOString(),
          actor: 'Super Admin (Sistema Mãe)',
          action: 'Unidade Provisionada',
          category: 'system',
          details: `Unidade "${tenantData.name}" configurada no Sistema Mãe com ${nbTotal} Notebooks e ${tbTotal} Tablets.`
        }
      ],
      settings: {
        schoolName: 'Device-Reserve',
        department: 'Plataforma de Gerenciamento e Empréstimo de Equipamentos',
        adminPassword: tenantData.adminPassword || existing.settings?.adminPassword || 'admin',
        stiPassword: existing.settings?.stiPassword || this.settings?.stiPassword || 'Pow0945@',
        allowOverbookingWarning: true,
        demoModeMaskPhones: false,
        techTeam: [
          {
            ...(existing.settings?.techTeam?.[0] || {}),
            id: 'tech1',
            name: t1Name,
            role: existing.settings?.techTeam?.[0]?.role || 'Suporte Operacional',
            password: existing.settings?.techTeam?.[0]?.password || tenantData.adminPassword || 'admin',
            active: existing.settings?.techTeam?.[0]?.active !== false,
            phone: cleanPhone(t1Phone),
            displayPhone: t1Phone,
            permissions: existing.settings?.techTeam?.[0]?.permissions || { canApprove: true, canHandover: true, canDelete: true }
          },
          {
            ...(existing.settings?.techTeam?.[1] || {}),
            id: 'tech2',
            name: t2Name,
            role: existing.settings?.techTeam?.[1]?.role || 'Infraestrutura & Ativos',
            password: existing.settings?.techTeam?.[1]?.password || tenantData.adminPassword || 'admin',
            active: existing.settings?.techTeam?.[1]?.active !== false,
            phone: cleanPhone(t2Phone),
            displayPhone: t2Phone,
            permissions: existing.settings?.techTeam?.[1]?.permissions || { canApprove: true, canHandover: true, canDelete: true }
          }
        ],
        notifications: existing.settings?.notifications || {
          browserPush: true,
          soundChime: true,
          whatsappNumber: '',
          notifyEmail: 'ti@instituicao.com.br'
        }
      },
      lastSyncAt: Date.now()
    };

    this.tenants[slug] = newUnit;
    localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(this.tenants));

    if (this.currentTenantId === slug) {
      this.loadTenantIntoActiveState(slug);
    }

    CloudSync.pushFullState({
      action: 'SYNC',
      tenantId: this.currentTenantId,
      tenants: this.tenants,
      inventory: this.inventory,
      requests: this.requests,
      logs: this.logs,
      settings: this.settings
    });

    window.dispatchEvent(new CustomEvent('device-reserve:state-updated', { detail: { source: 'superadmin' } }));
    return newUnit;
  },

  deleteTenant(tenantId) {
    if (tenantId === 'matriz' || Object.keys(this.tenants).length <= 1) return false;
    delete this.tenants[tenantId];
    localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(this.tenants));

    if (this.currentTenantId === tenantId) {
      this.loadTenantIntoActiveState('matriz');
    }

    CloudSync.pushFullState({
      action: 'SYNC',
      tenantId: this.currentTenantId,
      deletedTenantId: tenantId,
      tenants: this.tenants,
      inventory: this.inventory,
      requests: this.requests,
      logs: this.logs,
      settings: this.settings
    });

    window.dispatchEvent(new CustomEvent('device-reserve:state-updated', { detail: { source: 'superadmin' } }));
    return true;
  },

  setTheme(themeName, persist = true) {
    this.theme = themeName === 'dark' ? 'dark' : 'light';
    if (this.theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    if (persist) {
      localStorage.setItem(STORAGE_KEYS.THEME, this.theme);
    }
  },

  toggleTheme() {
    const next = this.theme === 'dark' ? 'light' : 'dark';
    this.setTheme(next, true);
    return next;
  },

  addLog(action, details, category = 'system', customActor = null) {
    const actor = customActor || (this.isAdmin ? this.getAdminActorName() : 'Portal do Solicitante');
    const entry = {
      id: 'LOG-' + Math.floor(1000 + Math.random() * 9000),
      timestamp: new Date().toISOString(),
      actor,
      action,
      category,
      details
    };
    this.logs.unshift(entry);
    if (this.logs.length > 200) {
      this.logs = this.logs.slice(0, 200);
    }
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(this.logs));
    this.syncActiveStateToTenantMap();
    return entry;
  },

  mergeRequestsById(localList = [], remoteList = [], deletedIds = []) {
    const deletedSet = new Set(deletedIds || []);
    const map = new Map();

    localList.forEach(req => {
      if (req && req.id && !deletedSet.has(req.id)) {
        map.set(req.id, req);
      }
    });

    remoteList.forEach(req => {
      if (!req || !req.id || deletedSet.has(req.id)) return;
      const existing = map.get(req.id);
      if (!existing) {
        map.set(req.id, req);
      } else {
        const tIn = new Date(req.updatedAt || req.createdAt || 0).getTime();
        const tCur = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
        if (tIn >= tCur) {
          map.set(req.id, { ...existing, ...req });
        }
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  },

  stableHash(obj) {
    if (obj === null || obj === undefined) return '';
    if (typeof obj !== 'object') return String(obj);
    if (Array.isArray(obj)) return '[' + obj.map(i => this.stableHash(i)).join(',') + ']';
    const keys = Object.keys(obj).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + this.stableHash(obj[k])).join(',') + '}';
  },

  handleCloudSyncUpdate(data, source) {
    if (!data) return;

    let changed = false;
    const hasRemoteTenants = data.tenants && typeof data.tenants === 'object' && Object.keys(data.tenants).length > 0;

    // 1. Sync Multi-Tenant Dictionary if present
    if (hasRemoteTenants) {
      Object.keys(data.tenants).forEach(tKey => {
        const remoteUnit = data.tenants[tKey];
        const localUnit = this.tenants[tKey];
        if (!localUnit) {
          this.tenants[tKey] = remoteUnit;
          changed = true;
        } else {
          const mergedReqs = this.mergeRequestsById(localUnit.requests || [], remoteUnit.requests || [], remoteUnit.deletedIds || []);
          if (this.stableHash(mergedReqs) !== this.stableHash(localUnit.requests || [])) {
            localUnit.requests = mergedReqs;
            changed = true;
          }
          if (remoteUnit.inventory && this.stableHash(remoteUnit.inventory) !== this.stableHash(localUnit.inventory)) {
            localUnit.inventory = remoteUnit.inventory;
            changed = true;
          }
          if (remoteUnit.settings && Object.keys(remoteUnit.settings).length > 0) {
            const nextUnitSettings = { ...localUnit.settings, ...remoteUnit.settings };
            if (this.stableHash(nextUnitSettings) !== this.stableHash(localUnit.settings)) {
              localUnit.settings = nextUnitSettings;
              localUnit.name = localUnit.settings.schoolName || remoteUnit.name || localUnit.name;
              changed = true;
            }
          }
        }
      });

      if (changed) {
        localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(this.tenants));
        this.loadTenantIntoActiveState(this.currentTenantId);
      }
    }

    // 2. Also handle single-unit payload updates if targeted at currentTenantId (only when not already handled by tenants map)
    const targetTenant = data.tenantId || 'matriz';
    if (!hasRemoteTenants && targetTenant === this.currentTenantId) {
      if (data.inventory && data.inventory.notebooks && data.inventory.notebooks.total !== undefined) {
        if (this.stableHash(data.inventory) !== this.stableHash(this.inventory)) {
          this.inventory = data.inventory;
          localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(this.inventory));
          changed = true;
        }
      }

      if (Array.isArray(data.requests)) {
        const localClearedAt = parseInt(localStorage.getItem('dr_last_cleared_at_' + this.currentTenantId) || '0', 10) || 0;
        const remoteClearedAt = data.lastClearedAt || 0;

        let nextRequests;
        if (data.action === 'CLEAR_ALL' || data.action === 'RESET_DEMO' || (remoteClearedAt > localClearedAt)) {
          nextRequests = data.requests;
          if (remoteClearedAt > 0) {
            localStorage.setItem('dr_last_cleared_at_' + this.currentTenantId, remoteClearedAt.toString());
          }
        } else {
          const deletedIds = Array.isArray(data.deletedIds) ? data.deletedIds : [];
          if (data.deletedId && !deletedIds.includes(data.deletedId)) {
            deletedIds.push(data.deletedId);
          }
          nextRequests = this.mergeRequestsById(this.requests, data.requests, deletedIds);
        }

        if (this.stableHash(nextRequests) !== this.stableHash(this.requests)) {
          this.requests = nextRequests;
          localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(this.requests));
          changed = true;
        }
      }

      if (Array.isArray(data.logs) && data.logs.length > 0) {
        const logMap = new Map();
        (this.logs || []).forEach(l => { if (l && l.id) logMap.set(l.id, l); });
        data.logs.forEach(l => { if (l && l.id) logMap.set(l.id, l); });
        const mergedLogs = Array.from(logMap.values())
          .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
          .slice(0, 200);

        if (this.stableHash(mergedLogs) !== this.stableHash(this.logs)) {
          this.logs = mergedLogs;
          localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(this.logs));
          changed = true;
        }
      }

      if (data.settings && Object.keys(data.settings).length > 0) {
        const nextSettings = { ...this.settings, ...data.settings };
        if (this.stableHash(nextSettings) !== this.stableHash(this.settings)) {
          this.settings = nextSettings;
          localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.settings));
          changed = true;
        }
      }

      if (changed) {
        this.syncActiveStateToTenantMap();
      }
    }

    if (changed) {
      window.dispatchEvent(new CustomEvent('device-reserve:state-updated', { detail: { source } }));
    }
  },

  setAdminAuth(isAuth, userObj = null) {
    this.isAdmin = isAuth;
    sessionStorage.setItem('devicereserve_admin_auth', isAuth ? 'true' : 'false');
    if (isAuth) {
      this.currentAdminUser = userObj || this.adminUsers[0];
      this.isSuperAdmin = !!this.currentAdminUser.isSuper;
      sessionStorage.setItem('devicereserve_admin_user', JSON.stringify(this.currentAdminUser));
      this.addLog('Login Administrativo', `Acesso autenticado como ${this.currentAdminUser.name}`, 'auth', this.currentAdminUser.name);
    } else {
      const prevName = this.getAdminActorName();
      this.currentAdminUser = null;
      this.isSuperAdmin = false;
      sessionStorage.removeItem('devicereserve_admin_user');
      this.addLog('Logout Administrativo', `Sessão encerrada por ${prevName}`, 'auth', prevName);
    }
  },

  getAdminActorName() {
    if (this.currentAdminUser && this.currentAdminUser.name) {
      return this.currentAdminUser.name;
    }
    return 'Gestão de TI';
  },

  saveInventory() {
    const timestamp = Date.now();
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(this.inventory));
    this.syncActiveStateToTenantMap();
    CloudSync.pushFullState({
      action: 'SYNC',
      tenantId: this.currentTenantId,
      tenants: this.tenants,
      inventory: this.inventory,
      requests: this.requests,
      logs: this.logs,
      settings: this.settings,
      timestamp
    });
    window.dispatchEvent(new CustomEvent('device-reserve:state-updated', { detail: { source: 'local' } }));
  },

  saveRequests(action = 'SYNC', deletedId = null) {
    const timestamp = Date.now();
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(this.requests));
    this.syncActiveStateToTenantMap();
    CloudSync.pushFullState({
      action,
      tenantId: this.currentTenantId,
      deletedId,
      tenants: this.tenants,
      inventory: this.inventory,
      requests: this.requests,
      logs: this.logs,
      settings: this.settings,
      timestamp
    });
    window.dispatchEvent(new CustomEvent('device-reserve:state-updated', { detail: { source: 'local' } }));
  },

  saveSettings() {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.settings));
    this.syncActiveStateToTenantMap();
    CloudSync.pushFullState({
      action: 'SYNC',
      tenantId: this.currentTenantId,
      tenants: this.tenants,
      inventory: this.inventory,
      requests: this.requests,
      logs: this.logs,
      settings: this.settings
    });
    window.dispatchEvent(new CustomEvent('device-reserve:state-updated', { detail: { source: 'local' } }));
  },

  addRequest(requestData) {
    const newId = 'REQ-' + Math.floor(1000 + Math.random() * 9000);
    const now = new Date().toISOString();
    const newRequest = {
      id: newId,
      status: STATUS.PENDING,
      createdAt: now,
      updatedAt: now,
      approvedBy: null,
      rejectionReason: null,
      pickupNotes: null,
      returnNotes: null,
      ...requestData
    };

    this.requests.unshift(newRequest);
    this.addLog(
      'Nova Solicitação Criada',
      `Pedido #${newId} por ${newRequest.teacherName} (${newRequest.discipline} - ${newRequest.gradeClass}) para ${newRequest.date}.`,
      'request',
      newRequest.teacherName
    );
    this.saveRequests();
    return newRequest;
  },

  addMultipleRequests(requestsArray) {
    const groupId = 'REC-' + Date.now().toString(36).toUpperCase();
    const created = [];

    requestsArray.forEach((data, index) => {
      const newId = 'REQ-' + Math.floor(1000 + Math.random() * 9000);
      const now = new Date().toISOString();
      const item = {
        id: newId,
        status: STATUS.PENDING,
        createdAt: now,
        updatedAt: now,
        approvedBy: null,
        rejectionReason: null,
        pickupNotes: null,
        returnNotes: null,
        recurrentGroupId: groupId,
        occurrenceIndex: index + 1,
        totalOccurrences: requestsArray.length,
        ...data
      };
      this.requests.unshift(item);
      created.push(item);
    });

    if (created.length > 0) {
      this.addLog(
        'Reserva Recorrente Criada',
        `Grupo ${groupId} (${created.length} semanas) criado por ${created[0].teacherName}.`,
        'request',
        created[0].teacherName
      );
    }

    this.saveRequests();
    return created;
  },

  updateRequestStatus(requestId, newStatus, extraData = {}) {
    const req = this.requests.find(r => r.id === requestId);
    if (req) {
      req.status = newStatus;
      req.updatedAt = new Date().toISOString();

      if (this.isAdmin && !extraData.approvedBy && (newStatus === STATUS.APPROVED || newStatus === STATUS.IN_USE)) {
        extraData.approvedBy = this.getAdminActorName();
      }

      Object.assign(req, extraData);

      const statusLabel = STATUS_LABELS[newStatus]?.label || newStatus;
      this.addLog(
        `Status Alterado: ${statusLabel}`,
        `Pedido #${req.id} (${req.teacherName}) atualizado para "${statusLabel}". ${extraData.pickupNotes || extraData.returnNotes || extraData.rejectionReason || ''}`.trim(),
        newStatus
      );

      this.saveRequests();
      return req;
    }
    return null;
  },

  deleteRequest(requestId) {
    const target = this.requests.find(r => r.id === requestId);
    this.requests = this.requests.filter(r => r.id !== requestId);
    if (target) {
      this.addLog('Pedido Excluído', `Pedido #${requestId} (${target.teacherName}) removido permanentemente.`, 'delete');
    }
    this.saveRequests('DELETE_ONE', requestId);
  },

  clearAllRequests() {
    const count = this.requests.length;
    this.requests = [];
    localStorage.setItem('dr_last_cleared_at_' + this.currentTenantId, Date.now().toString());
    this.addLog('Agenda Zerada', `Todas as ${count} reservas desta unidade foram limpas para início oficial.`, 'delete');
    this.saveRequests('CLEAR_ALL');
  },

  resetAllData() {
    this.tenants = generateDefaultTenants();
    localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(this.tenants));
    this.loadTenantIntoActiveState(this.currentTenantId);
    localStorage.setItem('dr_last_cleared_at_' + this.currentTenantId, Date.now().toString());
    this.addLog('Dados Demo Restaurados', 'Rede Multi-Unidades e reservas de demonstração recarregadas.', 'system');
    this.saveRequests('RESET_DEMO');
  }
};
