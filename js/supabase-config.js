/* ==========================================================================
   PRISMA FINANCE — CONFIGURAÇÃO CENTRAL, SUPABASE E UTILITÁRIOS
   Arquivo: js/supabase-config.js
   ========================================================================== */
(function (global) {
    'use strict';

    const SUPABASE_URL = 'https://ebomgngzpwaaghtcjllz.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVib21nbmd6cHdhYWdodGNqbGx6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA1NjU5MzMsImV4cCI6MjEwNjE0MTkzM30.0EBSn49Y0Bak3G6FlfVsGqXc3MxtJKdIzAutq0KnB-I';

    let dbClient = null;
    if (global.supabase && typeof global.supabase.createClient === 'function') {
        dbClient = global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } else {
        console.error('[PrismaConfig] SDK do Supabase não foi carregado antes de supabase-config.js.');
    }

    function onlyDigits(val) {
        return String(val || '').replace(/\D/g, '');
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function fmtBRL(value) {
        const num = Number(value);
        const safe = Number.isFinite(num) ? num : 0;
        return new Intl.NumberFormat('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        }).format(safe);
    }

    function fmtPct(value, decimals) {
        const num = Number(value);
        const safe = Number.isFinite(num) ? num : 0;
        const dec = typeof decimals === 'number' ? decimals : 2;
        return safe.toLocaleString('pt-BR', {
            minimumFractionDigits: dec,
            maximumFractionDigits: dec
        }) + '%';
    }

    function formatCnpjCpf(raw) {
        const d = onlyDigits(raw);
        if (d.length === 14) {
            return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
        }
        if (d.length === 11) {
            return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
        }
        return raw || '—';
    }

    function fmtDateBR(isoOrDate) {
        if (!isoOrDate) return '—';
        const d = new Date(isoOrDate);
        if (Number.isNaN(d.getTime())) return String(isoOrDate);
        return d.toLocaleDateString('pt-BR');
    }

    async function sha256Hex(text) {
        const input = String(text || '');
        if (global.crypto && global.crypto.subtle) {
            const data = new TextEncoder().encode(input);
            const hashBuffer = await global.crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(hashBuffer))
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
        }
        // Fallback determinístico caso rode sem HTTPS/localhost
        let hash = 5381;
        for (let i = 0; i < input.length; i += 1) {
            hash = ((hash << 5) + hash) + input.charCodeAt(i);
            hash &= 0xffffffff;
        }
        return 'fallback-' + Math.abs(hash).toString(16).padStart(16, '0');
    }

    function notify(message, isError) {
        const container = document.getElementById('toast-container');
        if (!container) {
            if (isError) console.error('[Prisma]', message);
            else console.log('[Prisma]', message);
            return;
        }
        const toast = document.createElement('div');
        toast.className = 'custom-toast' + (isError ? ' error' : '');
        toast.innerHTML =
            '<span style="margin-right:8px;">' + (isError ? '⚠️' : '✅') + '</span>' +
            '<span>' + escapeHtml(message) + '</span>';
        container.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 15);
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3800);
    }

    async function getEscritorioPadrao() {
        if (!dbClient) return null;
        const { data, error } = await dbClient
            .from('escritorios')
            .select('*')
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle();
        if (error) {
            console.warn('[PrismaConfig] Falha ao buscar escritório:', error.message);
            return null;
        }
        return data;
    }

    global.prismaDB = dbClient;
    global.formatoBRL = fmtBRL;
    global.simularAcao = notify;

    global.PrismaConfig = {
        db: dbClient,
        onlyDigits: onlyDigits,
        escapeHtml: escapeHtml,
        fmtBRL: fmtBRL,
        fmtPct: fmtPct,
        formatCnpjCpf: formatCnpjCpf,
        fmtDateBR: fmtDateBR,
        sha256Hex: sha256Hex,
        notify: notify,
        getEscritorioPadrao: getEscritorioPadrao
    };
})(window);
