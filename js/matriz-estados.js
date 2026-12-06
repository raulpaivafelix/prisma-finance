/* ==========================================================================
   PRISMA FINANCE — MATRIZ TRIBUTÁRIA DOS 27 ESTADOS + REFORMA CBS/IBS
   Arquivo: js/matriz-estados.js
   ========================================================================== */
(function (global) {
    'use strict';

    const ESTADOS_PADRAO = {
        AC: { uf: 'AC', ibge: '12', nome: 'Acre', grupo: 'demais', icmsInterno: 0.19, fcp: 0.00, ibsRef: 0.0005 },
        AL: { uf: 'AL', ibge: '27', nome: 'Alagoas', grupo: 'demais', icmsInterno: 0.205, fcp: 0.01, ibsRef: 0.0005 },
        AP: { uf: 'AP', ibge: '16', nome: 'Amapá', grupo: 'demais', icmsInterno: 0.18, fcp: 0.00, ibsRef: 0.0005 },
        AM: { uf: 'AM', ibge: '13', nome: 'Amazonas', grupo: 'demais', icmsInterno: 0.20, fcp: 0.00, ibsRef: 0.0005 },
        BA: { uf: 'BA', ibge: '29', nome: 'Bahia', grupo: 'demais', icmsInterno: 0.205, fcp: 0.00, ibsRef: 0.0005 },
        CE: { uf: 'CE', ibge: '23', nome: 'Ceará', grupo: 'demais', icmsInterno: 0.20, fcp: 0.00, ibsRef: 0.0005 },
        DF: { uf: 'DF', ibge: '53', nome: 'Distrito Federal', grupo: 'demais', icmsInterno: 0.20, fcp: 0.00, ibsRef: 0.0005 },
        ES: { uf: 'ES', ibge: '32', nome: 'Espírito Santo', grupo: 'demais', icmsInterno: 0.17, fcp: 0.00, ibsRef: 0.0005 },
        GO: { uf: 'GO', ibge: '52', nome: 'Goiás', grupo: 'demais', icmsInterno: 0.19, fcp: 0.00, ibsRef: 0.0005 },
        MA: { uf: 'MA', ibge: '21', nome: 'Maranhão', grupo: 'demais', icmsInterno: 0.23, fcp: 0.00, ibsRef: 0.0005 },
        MT: { uf: 'MT', ibge: '51', nome: 'Mato Grosso', grupo: 'demais', icmsInterno: 0.17, fcp: 0.00, ibsRef: 0.0005 },
        MS: { uf: 'MS', ibge: '50', nome: 'Mato Grosso do Sul', grupo: 'demais', icmsInterno: 0.17, fcp: 0.00, ibsRef: 0.0005 },
        MG: { uf: 'MG', ibge: '31', nome: 'Minas Gerais', grupo: 'sul_sudeste_exceto_es', icmsInterno: 0.18, fcp: 0.00, ibsRef: 0.0005 },
        PA: { uf: 'PA', ibge: '15', nome: 'Pará', grupo: 'demais', icmsInterno: 0.19, fcp: 0.00, ibsRef: 0.0005 },
        PB: { uf: 'PB', ibge: '25', nome: 'Paraíba', grupo: 'demais', icmsInterno: 0.20, fcp: 0.00, ibsRef: 0.0005 },
        PR: { uf: 'PR', ibge: '41', nome: 'Paraná', grupo: 'sul_sudeste_exceto_es', icmsInterno: 0.195, fcp: 0.00, ibsRef: 0.0005 },
        PE: { uf: 'PE', ibge: '26', nome: 'Pernambuco', grupo: 'demais', icmsInterno: 0.205, fcp: 0.00, ibsRef: 0.0005 },
        PI: { uf: 'PI', ibge: '22', nome: 'Piauí', grupo: 'demais', icmsInterno: 0.225, fcp: 0.00, ibsRef: 0.0005 },
        RJ: { uf: 'RJ', ibge: '33', nome: 'Rio de Janeiro', grupo: 'sul_sudeste_exceto_es', icmsInterno: 0.20, fcp: 0.02, ibsRef: 0.0005 },
        RN: { uf: 'RN', ibge: '24', nome: 'Rio Grande do Norte', grupo: 'demais', icmsInterno: 0.20, fcp: 0.00, ibsRef: 0.0005 },
        RS: { uf: 'RS', ibge: '43', nome: 'Rio Grande do Sul', grupo: 'sul_sudeste_exceto_es', icmsInterno: 0.17, fcp: 0.00, ibsRef: 0.0005 },
        RO: { uf: 'RO', ibge: '11', nome: 'Rondônia', grupo: 'demais', icmsInterno: 0.195, fcp: 0.00, ibsRef: 0.0005 },
        RR: { uf: 'RR', ibge: '14', nome: 'Roraima', grupo: 'demais', icmsInterno: 0.20, fcp: 0.00, ibsRef: 0.0005 },
        SC: { uf: 'SC', ibge: '42', nome: 'Santa Catarina', grupo: 'sul_sudeste_exceto_es', icmsInterno: 0.17, fcp: 0.00, ibsRef: 0.0005 },
        SP: { uf: 'SP', ibge: '35', nome: 'São Paulo', grupo: 'sul_sudeste_exceto_es', icmsInterno: 0.18, fcp: 0.00, ibsRef: 0.0005 },
        SE: { uf: 'SE', ibge: '28', nome: 'Sergipe', grupo: 'demais', icmsInterno: 0.19, fcp: 0.01, ibsRef: 0.0005 },
        TO: { uf: 'TO', ibge: '17', nome: 'Tocantins', grupo: 'demais', icmsInterno: 0.20, fcp: 0.00, ibsRef: 0.0005 }
    };

    let cacheEstados = JSON.parse(JSON.stringify(ESTADOS_PADRAO));
    let sincronizado = false;

    async function sincronizarComSupabase() {
        if (sincronizado || !global.PrismaConfig || !global.PrismaConfig.db) {
            return cacheEstados;
        }
        try {
            const { data, error } = await global.PrismaConfig.db
                .from('aliquotas_estaduais')
                .select('*');
            if (!error && Array.isArray(data) && data.length > 0) {
                data.forEach((row) => {
                    const uf = String(row.uf || '').toUpperCase().trim();
                    if (!uf) return;
                    cacheEstados[uf] = {
                        uf: uf,
                        ibge: String(row.codigo_ibge || (ESTADOS_PADRAO[uf] ? ESTADOS_PADRAO[uf].ibge : '')),
                        nome: row.nome_estado || uf,
                        grupo: row.grupo_interestadual || 'demais',
                        icmsInterno: Number(row.icms_interno) || 0.18,
                        fcp: Number(row.fcp_padrao) || 0,
                        ibsRef: Number(row.ibs_estadual_ref) || 0.0005
                    };
                });
                sincronizado = true;
            }
        } catch (err) {
            console.warn('[MatrizEstados] Usando matriz local embutida:', err.message);
        }
        return cacheEstados;
    }

    function listarEstados() {
        return Object.values(cacheEstados).sort((a, b) => a.uf.localeCompare(b.uf));
    }

    function porUf(uf) {
        const key = String(uf || '').toUpperCase().trim();
        return cacheEstados[key] || null;
    }

    function porCodigoIbge(codigo) {
        const cod = String(codigo || '').trim();
        return Object.values(cacheEstados).find((e) => e.ibge === cod) || null;
    }

    function fatorTransicaoIcms(anoReferencia) {
        const ano = Number(anoReferencia) || 2027;
        if (ano <= 2028) return 1.0;
        if (ano === 2029) return 0.9;
        if (ano === 2030) return 0.8;
        if (ano === 2031) return 0.7;
        if (ano === 2032) return 0.6;
        return 0.0;
    }

    function calcularRegraEstadual(opcoes) {
        const orig = porUf(opcoes && opcoes.ufOrigem);
        const dest = porUf(opcoes && opcoes.ufDestino);
        const isImportado = Boolean(opcoes && opcoes.produtoImportado);
        const ano = Number(opcoes && opcoes.anoReferencia) || 2027;

        if (!orig || !dest) {
            return {
                valido: false,
                erro: 'UF de origem ou destino não reconhecida.',
                escopo: 'indefinido',
                icmsAplicado: 0,
                icmsInternoDestino: 0,
                fcp: 0,
                difal: 0,
                ibsEstadualDestino: 0,
                fatorIcms: 1
            };
        }

        const fator = fatorTransicaoIcms(ano);
        const internaDest = dest.icmsInterno * fator;
        const fcpDest = dest.fcp * fator;

        if (orig.uf === dest.uf) {
            return {
                valido: true,
                escopo: 'interna',
                ufOrigem: orig.uf,
                ufDestino: dest.uf,
                nomeOrigem: orig.nome,
                nomeDestino: dest.nome,
                icmsAplicado: Number(internaDest.toFixed(4)),
                icmsInternoDestino: Number(internaDest.toFixed(4)),
                fcp: Number(fcpDest.toFixed(4)),
                difal: 0,
                ibsEstadualDestino: dest.ibsRef,
                fatorIcms: fator,
                resumo: 'Operação interna em ' + dest.uf + ' (ICMS ' + (internaDest * 100).toFixed(1) + '%' +
                    (fcpDest > 0 ? ' + FCP ' + (fcpDest * 100).toFixed(1) + '%' : '') + ')'
            };
        }

        let interBase = 0.12;
        if (isImportado) {
            interBase = 0.04;
        } else if (orig.grupo === 'sul_sudeste_exceto_es' && dest.grupo === 'demais') {
            interBase = 0.07;
        }

        const icmsInter = interBase * fator;
        const difal = Math.max(0, internaDest - icmsInter);

        return {
            valido: true,
            escopo: 'interestadual',
            ufOrigem: orig.uf,
            ufDestino: dest.uf,
            nomeOrigem: orig.nome,
            nomeDestino: dest.nome,
            icmsAplicado: Number(icmsInter.toFixed(4)),
            icmsInternoDestino: Number(internaDest.toFixed(4)),
            fcp: Number(fcpDest.toFixed(4)),
            difal: Number(difal.toFixed(4)),
            ibsEstadualDestino: dest.ibsRef,
            fatorIcms: fator,
            resumo: 'Interestadual ' + orig.uf + ' → ' + dest.uf +
                ' (ICMS ' + (icmsInter * 100).toFixed(1) + '% | Interna ' + dest.uf + ' ' + (internaDest * 100).toFixed(1) +
                '% | DIFAL ' + (difal * 100).toFixed(1) + '%' +
                (fcpDest > 0 ? ' + FCP ' + (fcpDest * 100).toFixed(1) + '%' : '') + ')'
        };
    }

    function taxaCreditoReformaPorRegime(regimeFornecedor, regimeComprador, anoReferencia) {
        const ano = Number(anoReferencia) || 2027;
        // Em 2027 inicia cobrança efetiva da CBS federal (~8,8% referência) + IBS teste (0,1%)
        const aliquotaPlena = ano >= 2033 ? 0.265 : (ano >= 2027 ? 0.089 : 0.01);

        // Comprador no Simples Nacional fechado não aproveita crédito de CBS/IBS
        if (regimeComprador === 'simples_fechado') {
            return {
                taxaAproveitavel: 0,
                aliquotaReferencia: aliquotaPlena,
                motivo: 'Empresa compradora no Simples Nacional fechado não apropria créditos de CBS/IBS.'
            };
        }

        if (regimeFornecedor === 'simples_fechado') {
            return {
                taxaAproveitavel: 0.025,
                aliquotaReferencia: aliquotaPlena,
                motivo: 'Fornecedor no Simples fechado transfere crédito reduzido (limitado ao efetivamente pago no DAS).'
            };
        }

        if (regimeFornecedor === 'simples_hibrido' || regimeFornecedor === 'lucro_presumido' || regimeFornecedor === 'lucro_real') {
            return {
                taxaAproveitavel: aliquotaPlena,
                aliquotaReferencia: aliquotaPlena,
                motivo: 'Fornecedor em regime regular/híbrido transfere crédito integral de CBS/IBS condicionado à extinção do tributo.'
            };
        }

        return {
            taxaAproveitavel: 0,
            aliquotaReferencia: aliquotaPlena,
            motivo: 'Regime do fornecedor não informado — crédito estimado de forma conservadora em 0%.'
        };
    }

    function popularSelectEstados(selectElement, ufSelecionada) {
        if (!selectElement) return;
        const estados = listarEstados();
        const selected = String(ufSelecionada || '').toUpperCase();
        selectElement.innerHTML = estados.map((e) => {
            const sel = e.uf === selected ? ' selected' : '';
            const extra = e.fcp > 0 ? ' (+' + (e.fcp * 100).toFixed(0) + '% FCP)' : '';
            return '<option value="' + e.uf + '"' + sel + '>' + e.uf + ' — ' + e.nome + ' (' + (e.icmsInterno * 100).toFixed(1) + '%' + extra + ')</option>';
        }).join('');
    }

    global.PrismaMatrizEstados = {
        sincronizarComSupabase: sincronizarComSupabase,
        listarEstados: listarEstados,
        porUf: porUf,
        porCodigoIbge: porCodigoIbge,
        calcularRegraEstadual: calcularRegraEstadual,
        taxaCreditoReformaPorRegime: taxaCreditoReformaPorRegime,
        popularSelectEstados: popularSelectEstados
    };
})(window);