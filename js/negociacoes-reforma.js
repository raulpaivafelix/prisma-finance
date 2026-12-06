/* ==========================================================================
   PRISMA FINANCE — MESA DE NEGOCIAÇÕES (REFORMA 2027) E CENTRAL DE CHAMADOS
   Arquivo: js/negociacoes-reforma.js
   ========================================================================== */
(function (global) {
    'use strict';

    function simularNegociacao(params) {
        const matriz = global.PrismaMatrizEstados;
        if (!matriz) {
            throw new Error('js/matriz-estados.js precisa ser carregado antes de negociacoes-reforma.js.');
        }

        const valorProposta = Math.max(0, Number(params.valorProposta) || 0);
        const valorFrete = Math.max(0, Number(params.valorFrete) || 0);
        const baseCalculo = valorProposta + valorFrete;

        const regraUf = matriz.calcularRegraEstadual({
            ufOrigem: params.ufOrigem,
            ufDestino: params.ufDestino,
            produtoImportado: Boolean(params.produtoImportado),
            anoReferencia: Number(params.anoReferencia) || 2027
        });

        const regraReforma = matriz.taxaCreditoReformaPorRegime(
            params.fornecedorRegime || 'desconhecido',
            params.clienteRegime || 'lucro_presumido',
            Number(params.anoReferencia) || 2027
        );

        const valorDifal = regraUf.valido ? baseCalculo * regraUf.difal : 0;
        const valorFcp = regraUf.valido ? baseCalculo * regraUf.fcp : 0;
        const creditoCbsIbs = baseCalculo * regraReforma.taxaAproveitavel;
        const custoLiquidoReal = Math.max(0, baseCalculo + valorDifal + valorFcp - creditoCbsIbs);

        const alertas = [];
        if (regraUf.valido && regraUf.escopo === 'interestadual' && (regraUf.difal + regraUf.fcp) > 0) {
            alertas.push(
                'Operação interestadual (' + regraUf.ufOrigem + ' → ' + regraUf.ufDestino + '): ' +
                'alíquota interestadual de ' + (regraUf.icmsAplicado * 100).toFixed(1) + '% com DIFAL + FCP estimado de ' +
                ((regraUf.difal + regraUf.fcp) * 100).toFixed(1) + '%.'
            );
        }
        if (params.fornecedorRegime === 'simples_fechado' && params.clienteRegime !== 'simples_fechado') {
            const perdaPotencial = baseCalculo * Math.max(0, regraReforma.aliquotaReferencia - regraReforma.taxaAproveitavel);
            alertas.push(
                'Atenção Reforma 2027: fornecedor no Simples fechado reduz seu crédito de CBS/IBS em cerca de ' +
                (global.PrismaConfig ? global.PrismaConfig.fmtBRL(perdaPotencial) : perdaPotencial.toFixed(2)) +
                ' nesta negociação.'
            );
        }

        return {
            baseCalculo: Number(baseCalculo.toFixed(2)),
            regraUf: regraUf,
            aliquotaIcmsPct: Number((regraUf.icmsAplicado * 100).toFixed(2)),
            aliquotaDifalPct: Number((regraUf.difal * 100).toFixed(2)),
            aliquotaFcpPct: Number((regraUf.fcp * 100).toFixed(2)),
            valorDifalFcp: Number((valorDifal + valorFcp).toFixed(2)),
            creditoCbsIbsEstimado: Number(creditoCbsIbs.toFixed(2)),
            custoLiquidoReal: Number(custoLiquidoReal.toFixed(2)),
            motivoReforma: regraReforma.motivo,
            alertas: alertas
        };
    }

    async function enviarSolicitacaoNegociacao(dados) {
        const db = global.PrismaConfig ? global.PrismaConfig.db : null;
        if (!db) throw new Error('Supabase não inicializado.');

        const simulacao = simularNegociacao(dados);

        let escritorioId = dados.escritorioId;
        if (!escritorioId) {
            const esc = await global.PrismaConfig.getEscritorioPadrao();
            escritorioId = esc ? esc.id : null;
        }
        if (!escritorioId) {
            throw new Error('Nenhum escritório cadastrado na tabela escritorios. Execute o SQL de evolução no Supabase.');
        }

        const payload = {
            escritorio_id: escritorioId,
            cnpj_cliente: dados.cnpjCliente,
            solicitado_por_email: dados.solicitadoPorEmail || null,
            tipo_negociacao: dados.tipoNegociacao || 'compra_fornecedor',
            titulo: dados.titulo,
            fornecedor_cnpj: dados.fornecedorCnpj || null,
            fornecedor_nome: dados.fornecedorNome || null,
            fornecedor_regime: dados.fornecedorRegime || 'desconhecido',
            uf_origem: String(dados.ufOrigem || 'RN').toUpperCase(),
            uf_destino: String(dados.ufDestino || 'RN').toUpperCase(),
            ncm: dados.ncm || null,
            produto_importado: Boolean(dados.produtoImportado),
            valor_proposta: Number(dados.valorProposta) || 0,
            valor_frete: Number(dados.valorFrete) || 0,
            observacao_cliente: dados.observacaoCliente || null,
            aliquota_icms_pct: simulacao.aliquotaIcmsPct,
            aliquota_difal_pct: simulacao.aliquotaDifalPct,
            aliquota_fcp_pct: simulacao.aliquotaFcpPct,
            credito_cbs_ibs_estimado: simulacao.creditoCbsIbsEstimado,
            custo_liquido_real: simulacao.custoLiquidoReal,
            status: 'aguardando_escritorio'
        };

        const { data, error } = await db
            .from('negociacoes_reforma')
            .insert([payload])
            .select()
            .single();

        if (error) throw error;

        // Dispara aviso automático na central de chamados do escritório
        await db.from('chamados_suporte').insert([{
            escritorio_id: escritorioId,
            cnpj_cliente: dados.cnpjCliente,
            remetente: 'cliente',
            categoria: 'negociacao_reforma',
            negociacao_id: data.id,
            mensagem: '⚖️ Pedido de auxílio na Reforma Tributária: "' + dados.titulo +
                '" (' + payload.uf_origem + ' → ' + payload.uf_destino +
                ' | Custo líquido estimado: ' + global.PrismaConfig.fmtBRL(simulacao.custoLiquidoReal) + ').'
        }]);

        return { registro: data, simulacao: simulacao };
    }

    async function listarNegociacoes(filtros) {
        const db = global.PrismaConfig ? global.PrismaConfig.db : null;
        if (!db) return [];

        let query = db
            .from('negociacoes_reforma')
            .select('*')
            .order('created_at', { ascending: false });

        if (filtros && filtros.cnpjCliente) {
            query = query.eq('cnpj_cliente', filtros.cnpjCliente);
        }
        if (filtros && filtros.escritorioId) {
            query = query.eq('escritorio_id', filtros.escritorioId);
        }

        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    }

    async function responderParecerContador(negociacaoId, parecerObj) {
        const db = global.PrismaConfig ? global.PrismaConfig.db : null;
        if (!db) throw new Error('Supabase não inicializado.');

        const updatePayload = {
            status: 'respondido',
            parecer_escritorio: parecerObj.parecer, // 'aprovado', 'renegociar', 'nao_recomendado'
            preco_alvo_sugerido: parecerObj.precoAlvo ? Number(parecerObj.precoAlvo) : null,
            orientacao_contador: parecerObj.orientacao,
            respondido_em: new Date().toISOString()
        };

        const { data, error } = await db
            .from('negociacoes_reforma')
            .update(updatePayload)
            .eq('id', negociacaoId)
            .select()
            .single();

        if (error) throw error;

        // Envia notificação direta para o chat do cliente
        if (data && data.cnpj_cliente) {
            await db.from('chamados_suporte').insert([{
                escritorio_id: data.escritorio_id,
                cnpj_cliente: data.cnpj_cliente,
                remetente: 'escritorio',
                categoria: 'negociacao_reforma',
                negociacao_id: data.id,
                mensagem: '✅ Parecer oficial do escritório em "' + data.titulo + '": ' +
                    String(parecerObj.parecer || '').toUpperCase() + ' — ' + parecerObj.orientacao
            }]);
        }

        return data;
    }

    async function listarMensagensChat(cnpjCliente, incluirNotasInternas) {
        const db = global.PrismaConfig ? global.PrismaConfig.db : null;
        if (!db || !cnpjCliente) return [];

        let query = db
            .from('chamados_suporte')
            .select('*')
            .eq('cnpj_cliente', cnpjCliente)
            .order('created_at', { ascending: true });

        if (!incluirNotasInternas) {
            query = query.eq('nota_interna', false);
        }

        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    }

    async function enviarMensagemChat(opcoes) {
        const db = global.PrismaConfig ? global.PrismaConfig.db : null;
        if (!db) throw new Error('Supabase não inicializado.');

        const texto = String(opcoes.mensagem || '').trim();
        if (!texto || !opcoes.cnpjCliente) return null;

        let escritorioId = opcoes.escritorioId;
        if (!escritorioId) {
            const esc = await global.PrismaConfig.getEscritorioPadrao();
            escritorioId = esc ? esc.id : null;
        }

        const { data, error } = await db
            .from('chamados_suporte')
            .insert([{
                escritorio_id: escritorioId,
                cnpj_cliente: opcoes.cnpjCliente,
                remetente: opcoes.remetente || 'cliente',
                categoria: opcoes.categoria || 'geral',
                documento_id: opcoes.documentoId || null,
                negociacao_id: opcoes.negociacaoId || null,
                nota_interna: Boolean(opcoes.notaInterna),
                mensagem: texto
            }])
            .select()
            .single();

        if (error) throw error;
        return data;
    }

    global.PrismaNegociacoes = {
        simularNegociacao: simularNegociacao,
        enviarSolicitacaoNegociacao: enviarSolicitacaoNegociacao,
        listarNegociacoes: listarNegociacoes,
        responderParecerContador: responderParecerContador,
        listarMensagensChat: listarMensagensChat,
        enviarMensagemChat: enviarMensagemChat
    };
})(window);