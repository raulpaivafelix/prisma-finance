/* ==========================================================================
   PRISMA FINANCE — CONFIGURAÇÃO CENTRAL, SUPABASE E UTILITÁRIOS (v2.0)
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

    function aplicarMascaraCnpj(inputEl) {
        if (!inputEl) return;
        inputEl.addEventListener('input', () => {
            let v = onlyDigits(inputEl.value).slice(0, 14);
            if (v.length > 12) v = v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})$/, '$1.$2.$3/$4-$5');
            else if (v.length > 8) v = v.replace(/^(\d{2})(\d{3})(\d{3})(\d{1,4})$/, '$1.$2.$3/$4');
            else if (v.length > 5) v = v.replace(/^(\d{2})(\d{3})(\d{1,3})$/, '$1.$2.$3');
            else if (v.length > 2) v = v.replace(/^(\d{2})(\d{1,3})$/, '$1.$2');
            inputEl.value = v;
        });
    }

    function fmtDateBR(isoOrDate) {
        if (!isoOrDate) return '—';
        const d = new Date(isoOrDate);
        if (Number.isNaN(d.getTime())) return String(isoOrDate);
        return d.toLocaleDateString('pt-BR');
    }

    function fmtDateTimeBR(isoOrDate) {
        if (!isoOrDate) return '—';
        const d = new Date(isoOrDate);
        if (Number.isNaN(d.getTime())) return String(isoOrDate);
        return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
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

    // Consulta automática de CNPJ (BrasilAPI gratuita, com timeout seguro)
    async function consultarCNPJ(cnpjRaw) {
        const digits = onlyDigits(cnpjRaw);
        if (digits.length !== 14) {
            throw new Error('Informe os 14 dígitos do CNPJ para consultar.');
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
            const resp = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + digits, {
                signal: controller.signal
            });
            if (!resp.ok) {
                throw new Error('CNPJ não encontrado na Receita Federal.');
            }
            const data = await resp.json();
            return {
                cnpj: formatCnpjCpf(digits),
                razaoSocial: data.razao_social || '',
                nomeFantasia: data.nome_fantasia || data.razao_social || '',
                uf: String(data.uf || '').toUpperCase(),
                municipio: data.municipio || '',
                situacao: data.descricao_situacao_cadastral || 'ATIVA',
                regimeSugerido: data.opcao_pelo_simples === true ? 'simples_fechado' : 'lucro_presumido'
            };
        } catch (err) {
            if (err && err.name === 'AbortError') {
                throw new Error('Tempo esgotado ao consultar CNPJ. Preencha manualmente.');
            }
            throw err;
        } finally {
            clearTimeout(timer);
        }
    }

    // Exportação para Excel brasileiro (.CSV com BOM UTF-8 e separador ";")
    function exportarCSV(nomeArquivo, cabecalhos, linhas) {
        const escapeCell = (val) => {
            const s = String(val == null ? '' : val).replace(/\r?\n/g, ' ');
            return '"' + s.replace(/"/g, '""') + '"';
        };
        const headerLine = cabecalhos.map(escapeCell).join(';');
        const bodyLines = (linhas || []).map((row) => row.map(escapeCell).join(';'));
        const csvContent = '\uFEFF' + [headerLine].concat(bodyLines).join('\r\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = nomeArquivo.endsWith('.csv') ? nomeArquivo : (nomeArquivo + '.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // Espelho de Impressão / Salvar em PDF de qualquer nota fiscal diagnosticada
    function imprimirRaioX(doc, nomeEmpresa) {
        if (!doc) return;
        const tributos = Array.isArray(doc.detalhamento_impostos) ? doc.detalhamento_impostos : [];
        const rota = (doc.uf_origem && doc.uf_destino) ? (doc.uf_origem + ' → ' + doc.uf_destino) : 'Não informada';
        const linhasTributos = tributos.length
            ? tributos.map((t) =>
                '<tr>' +
                    '<td><strong>' + escapeHtml(t.nome || t.codigo) + '</strong></td>' +
                    '<td>' + escapeHtml(t.categoria || '—') + '</td>' +
                    '<td>' + escapeHtml(fmtPct(t.aliquotaNominalPct || 0)) + '</td>' +
                    '<td>' + escapeHtml(fmtPct(t.cargaEfetivaPct || 0)) + '</td>' +
                    '<td style="text-align:right;font-weight:700;">' + escapeHtml(fmtBRL(t.valor || 0)) + '</td>' +
                    '<td>' + escapeHtml(t.explicacao || '—') + '</td>' +
                '</tr>'
            ).join('')
            : '<tr><td colspan="6" style="text-align:center;color:#6b7280;padding:16px;">Lançamento sem detalhamento individual de tags XML.</td></tr>';

        const win = global.open('', '_blank', 'width=960,height=720');
        if (!win) {
            notify('Permita pop-ups no navegador para gerar o PDF de impressão.', true);
            return;
        }

        win.document.write(
            '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">' +
            '<title>Raio-X Fiscal — Prisma Finance</title>' +
            '<style>' +
                'body{font-family:Arial,sans-serif;color:#111827;padding:28px;line-height:1.45;}' +
                '.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #10b981;padding-bottom:14px;margin-bottom:20px;}' +
                '.head h1{font-size:20px;margin:0 0 4px;} .head small{color:#4b5563;}' +
                '.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px;}' +
                '.box{border:1px solid #d1d5db;border-radius:8px;padding:12px;background:#f9fafb;}' +
                '.box small{display:block;font-size:11px;color:#6b7280;text-transform:uppercase;}' +
                '.box strong{display:block;font-size:16px;margin-top:4px;}' +
                '.meta{border:1px solid #d1d5db;border-radius:8px;padding:12px;margin-bottom:20px;font-size:13px;}' +
                'table{width:100%;border-collapse:collapse;font-size:12px;}' +
                'th{background:#f3f4f6;text-align:left;padding:9px;border-bottom:2px solid #d1d5db;}' +
                'td{padding:9px;border-bottom:1px solid #e5e7eb;vertical-align:top;}' +
                '.foot{margin-top:24px;font-size:11px;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:10px;display:flex;justify-content:space-between;}' +
                '@media print{.no-print{display:none;}}' +
            '</style></head><body>' +
            '<div class="head">' +
                '<div><h1>Relatório Raio-X Fiscal — Prisma Finance</h1><small>Empresa: ' + escapeHtml(nomeEmpresa || formatCnpjCpf(doc.cliente_doc)) + '</small></div>' +
                '<div style="text-align:right;"><small>Emitido em ' + escapeHtml(fmtDateTimeBR(new Date().toISOString())) + '</small><br><button class="no-print" onclick="window.print()" style="margin-top:6px;padding:6px 12px;background:#10b981;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Imprimir / Salvar PDF</button></div>' +
            '</div>' +
            '<div class="meta">' +
                '<strong>CNPJ Cliente:</strong> ' + escapeHtml(formatCnpjCpf(doc.cliente_doc)) + ' &nbsp;|&nbsp; ' +
                '<strong>Direção:</strong> ' + escapeHtml(String(doc.direcao || 'saida').toUpperCase()) + ' &nbsp;|&nbsp; ' +
                '<strong>Rota Estadual:</strong> ' + escapeHtml(rota) + ' &nbsp;|&nbsp; ' +
                '<strong>Status SEFAZ:</strong> ' + escapeHtml(String(doc.status_sefaz || 'autorizada').toUpperCase()) + '<br>' +
                '<strong>Chave de Acesso (44 dígitos):</strong> <span style="font-family:monospace;">' + escapeHtml(doc.chave_acesso || 'Não informada (lançamento manual)') + '</span>' +
            '</div>' +
            '<div class="grid">' +
                '<div class="box"><small>Valor Total da Nota</small><strong>' + escapeHtml(fmtBRL(doc.valor || 0)) + '</strong></div>' +
                '<div class="box"><small>Total de Impostos</small><strong>' + escapeHtml(fmtBRL(doc.total_impostos || 0)) + '</strong></div>' +
                '<div class="box"><small>Carga Efetiva</small><strong>' + escapeHtml(fmtPct(doc.carga_efetiva_pct || 0)) + '</strong></div>' +
                '<div class="box"><small>Crédito CBS/IBS</small><strong>' + escapeHtml(fmtBRL(doc.credito_cbs_ibs || 0)) + '</strong></div>' +
            '</div>' +
            '<h3 style="margin:0 0 10px;font-size:15px;">Detalhamento dos Tributos</h3>' +
            '<table><thead><tr><th>Tributo</th><th>Categoria</th><th>Alíquota Nominal</th><th>Carga Efetiva</th><th style="text-align:right;">Valor (R$)</th><th>Explicação</th></tr></thead><tbody>' +
                linhasTributos +
            '</tbody></table>' +
            '<div class="foot"><span>Documento de apoio analítico gerado pelo Prisma Finance. Não substitui a escrituração fiscal oficial.</span><span>Contato: (46) 9 9140-0928</span></div>' +
            '</body></html>'
        );
        win.document.close();
        win.focus();
    }

    function getBaseUrl() {
        const href = global.location.href.split('?')[0].split('#')[0];
        return href.substring(0, href.lastIndexOf('/') + 1);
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
        aplicarMascaraCnpj: aplicarMascaraCnpj,
        fmtDateBR: fmtDateBR,
        fmtDateTimeBR: fmtDateTimeBR,
        sha256Hex: sha256Hex,
        notify: notify,
        getEscritorioPadrao: getEscritorioPadrao,
        consultarCNPJ: consultarCNPJ,
        exportarCSV: exportarCSV,
        imprimirRaioX: imprimirRaioX,
        getBaseUrl: getBaseUrl
    };
})(window);