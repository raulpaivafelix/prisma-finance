/* ==========================================================================
   PRISMA FINANCE — DIAGNOSTICADOR DE NOTAS FISCAIS (RAIO-X INTEGRADO)
   Arquivo: js/diagnosticador-fiscal.js
   ========================================================================== */
(function (global) {
    'use strict';

    const DICIONARIO_TRIBUTOS = {
        ICMS: { nome: 'ICMS', categoria: 'embutido', esfera: 'Estadual', explicacao: 'Imposto estadual sobre circulação de mercadorias e transporte interestadual, embutido no preço.' },
        ICMS_ST: { nome: 'ICMS-ST', categoria: 'por_fora', esfera: 'Estadual', explicacao: 'Substituição Tributária estadual cobrada antecipadamente na cadeia; soma ao total da nota.' },
        DIFAL: { nome: 'DIFAL', categoria: 'embutido', esfera: 'Estadual', explicacao: 'Diferencial de alíquota entre o Estado de origem e o Estado de destino na compra interestadual.' },
        FCP: { nome: 'FCP / FECP', categoria: 'embutido', esfera: 'Estadual', explicacao: 'Adicional estadual destinado ao Fundo de Combate à Pobreza.' },
        IPI: { nome: 'IPI', categoria: 'por_fora', esfera: 'Federal', explicacao: 'Imposto sobre Produtos Industrializados cobrado por fora, somando ao valor final.' },
        II: { nome: 'II', categoria: 'embutido', esfera: 'Federal', explicacao: 'Imposto de Importação incidente sobre mercadorias trazidas do exterior.' },
        PIS: { nome: 'PIS', categoria: 'embutido', esfera: 'Federal', explicacao: 'Contribuição federal sobre o faturamento (em transição para a CBS em 2027).' },
        COFINS: { nome: 'COFINS', categoria: 'embutido', esfera: 'Federal', explicacao: 'Contribuição federal para seguridade social (em transição para a CBS em 2027).' },
        ISS: { nome: 'ISS', categoria: 'embutido', esfera: 'Municipal', explicacao: 'Imposto municipal sobre prestação de serviços.' },
        ISS_RET: { nome: 'ISS Retido', categoria: 'retido', esfera: 'Municipal', explicacao: 'ISS descontado na fonte pelo tomador, reduzindo o valor líquido pago.' },
        IRRF: { nome: 'IRRF', categoria: 'retido', esfera: 'Federal', explicacao: 'Imposto de Renda Retido na Fonte descontado no pagamento do serviço.' },
        CSLL: { nome: 'CSLL Retida', categoria: 'retido', esfera: 'Federal', explicacao: 'Contribuição Social sobre o Lucro Líquido retida na fonte.' },
        INSS: { nome: 'INSS Retido', categoria: 'retido', esfera: 'Federal', explicacao: 'Contribuição previdenciária retida na fonte sobre serviços com cessão de mão de obra.' },
        IBS: { nome: 'IBS (Reforma)', categoria: 'reforma_2026', esfera: 'Estadual/Municipal', explicacao: 'Imposto sobre Bens e Serviços que substituirá gradualmente ICMS e ISS.' },
        CBS: { nome: 'CBS (Reforma)', categoria: 'reforma_2026', esfera: 'Federal', explicacao: 'Contribuição sobre Bens e Serviços que substitui PIS e COFINS com crédito amplo.' },
        IS: { nome: 'Imposto Seletivo', categoria: 'reforma_2026', esfera: 'Federal', explicacao: 'Tributo federal sobre itens específicos previstos na Reforma Tributária.' }
    };

    function onlyDigits(v) {
        return global.PrismaConfig ? global.PrismaConfig.onlyDigits(v) : String(v || '').replace(/\D/g, '');
    }

    function firstText(parent, tagNames) {
        if (!parent) return '';
        const list = Array.isArray(tagNames) ? tagNames : [tagNames];
        for (let i = 0; i < list.length; i += 1) {
            const nodes = parent.getElementsByTagNameNS('*', list[i]);
            if (nodes && nodes.length > 0 && nodes[0].textContent != null) {
                const txt = nodes[0].textContent.trim();
                if (txt !== '') return txt;
            }
        }
        return '';
    }

    function firstNum(parent, tagNames) {
        const raw = firstText(parent, tagNames);
        if (!raw) return 0;
        const normalized = raw.includes(',') && !raw.includes('.')
            ? raw.replace(',', '.')
            : raw.replace(/,/g, '');
        const num = parseFloat(normalized);
        return Number.isFinite(num) ? num : 0;
    }

    function sumTagValues(parent, tagName) {
        if (!parent) return 0;
        const nodes = parent.getElementsByTagNameNS('*', tagName);
        let total = 0;
        for (let i = 0; i < nodes.length; i += 1) {
            const val = parseFloat(String(nodes[i].textContent || '').trim().replace(',', '.'));
            if (Number.isFinite(val)) total += val;
        }
        return total;
    }

    function validarChave44(chaveRaw) {
        const chave = onlyDigits(chaveRaw);
        if (chave.length !== 44) {
            return { valida: false, erro: 'A chave precisa ter exatamente 44 dígitos numéricos.' };
        }

        let soma = 0;
        let peso = 2;
        for (let i = 42; i >= 0; i -= 1) {
            soma += parseInt(chave.charAt(i), 10) * peso;
            peso = peso === 9 ? 2 : peso + 1;
        }
        const resto = soma % 11;
        const dvCalculado = (resto === 0 || resto === 1) ? 0 : (11 - resto);
        const dvInformado = parseInt(chave.charAt(43), 10);

        if (dvCalculado !== dvInformado) {
            return { valida: false, erro: 'Dígito verificador (Módulo 11 SEFAZ) inválido.' };
        }

        const cUF = chave.slice(0, 2);
        const aa = chave.slice(2, 4);
        const mm = chave.slice(4, 6);
        const cnpjEmitente = chave.slice(6, 20);
        const modelo = chave.slice(20, 22);
        const serie = String(parseInt(chave.slice(22, 25), 10));
        const numero = String(parseInt(chave.slice(25, 34), 10));
        const estadoInfo = global.PrismaMatrizEstados ? global.PrismaMatrizEstados.porCodigoIbge(cUF) : null;

        const mapaModelos = { '55': 'NF-e (55)', '65': 'NFC-e (65)', '57': 'CT-e (57)', '67': 'CT-e OS (67)' };

        return {
            valida: true,
            chave: chave,
            codigoUf: cUF,
            ufOrigem: estadoInfo ? estadoInfo.uf : '',
            nomeEstado: estadoInfo ? estadoInfo.nome : 'UF ' + cUF,
            competencia: mm + '/20' + aa,
            cnpjEmitente: cnpjEmitente,
            modeloCodigo: modelo,
            modeloLabel: mapaModelos[modelo] || ('Modelo ' + modelo),
            serie: serie,
            numero: numero
        };
    }

    function detectarStatusSefazXml(xmlDoc) {
        const cStat = firstText(xmlDoc, ['cStat']);
        const xMotivo = firstText(xmlDoc, ['xMotivo']);

        if (['101', '151', '155'].includes(cStat)) {
            return { status: 'cancelada', motivo: xMotivo || ('Cancelada (cStat ' + cStat + ')') };
        }
        if (['110', '301', '302', '303'].includes(cStat)) {
            return { status: 'denegada', motivo: xMotivo || ('Uso Denegado (cStat ' + cStat + ')') };
        }
        if (cStat === '102') {
            return { status: 'cancelada', motivo: xMotivo || 'Numeração Inutilizada (cStat 102)' };
        }

        const nfseCancel = xmlDoc.getElementsByTagNameNS('*', 'NfseCancelamento');
        const nfseStatus = firstText(xmlDoc, ['Status']);
        if ((nfseCancel && nfseCancel.length > 0) || nfseStatus === '2') {
            return { status: 'cancelada', motivo: 'NFS-e marcada como cancelada no XML.' };
        }

        return { status: 'autorizada', motivo: xMotivo || 'Autorizada' };
    }

    async function analisarXml(xmlText, fileName, cnpjEmpresaReferencia) {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
        if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
            throw new Error('XML malformado ou corrompido: ' + (fileName || 'arquivo'));
        }

        const fileHash = global.PrismaConfig
            ? await global.PrismaConfig.sha256Hex(xmlText)
            : String(Date.now());

        // 1. Verifica se é XML de Evento de Cancelamento (110111 / 110112)
        const tpEvento = firstText(xmlDoc, ['tpEvento']);
        if (tpEvento === '110111' || tpEvento === '110112') {
            return {
                isEventoCancelamento: true,
                fileName: fileName || 'evento_cancelamento.xml',
                fileHash: fileHash,
                chaveAcesso: onlyDigits(firstText(xmlDoc, ['chNFe', 'chCTe'])),
                protocolo: firstText(xmlDoc, ['nProt']),
                motivo: firstText(xmlDoc, ['xJust', 'xEvento']) || 'Cancelamento homologado via evento SEFAZ',
                dataEvento: firstText(xmlDoc, ['dhEvento', 'dhRegEvento'])
            };
        }

        const isNfe = xmlDoc.getElementsByTagNameNS('*', 'infNFe').length > 0;
        const isCte = xmlDoc.getElementsByTagNameNS('*', 'infCte').length > 0;
        const isNfse = !isNfe && !isCte && (
            xmlDoc.getElementsByTagNameNS('*', 'InfNfse').length > 0 ||
            xmlDoc.getElementsByTagNameNS('*', 'InfDeclaracaoPrestacaoServico').length > 0 ||
            xmlDoc.getElementsByTagNameNS('*', 'CompNfse').length > 0
        );

        if (!isNfe && !isCte && !isNfse) {
            throw new Error('Documento XML não reconhecido como NF-e, NFC-e, CT-e ou NFS-e.');
        }

        let tipoNota = 'NF-e';
        let chaveAcesso = '';
        let numero = '';
        let serie = '';
        let dataEmissao = '';
        let emitCnpj = '';
        let emitNome = '';
        let emitUf = '';
        let destCnpj = '';
        let destNome = '';
        let destUf = '';
        let valorTotal = 0;
        let direcao = 'saida';
        let metodoDirecao = 'estrutura_xml';
        let possuiItemImportado = false;
        const tributos = [];

        function addTributo(code, valor, aliquotaNominal) {
            const val = Number(valor) || 0;
            if (val <= 0) return;
            const dict = DICIONARIO_TRIBUTOS[code] || {
                nome: code,
                categoria: 'embutido',
                esfera: 'Fiscal',
                explicacao: 'Tributo destacado no documento fiscal.'
            };
            tributos.push({
                codigo: code,
                nome: dict.nome,
                categoria: dict.categoria,
                esfera: dict.esfera,
                valor: Number(val.toFixed(2)),
                aliquotaNominalPct: Number((Number(aliquotaNominal) || 0).toFixed(2)),
                cargaEfetivaPct: valorTotal > 0 ? Number(((val / valorTotal) * 100).toFixed(2)) : 0,
                explicacao: dict.explicacao
            });
        }

        if (isNfe) {
            const infNFe = xmlDoc.getElementsByTagNameNS('*', 'infNFe')[0];
            const mod = firstText(infNFe, ['mod']);
            tipoNota = mod === '65' ? 'NFC-e (65)' : 'NF-e (55)';
            const idAttr = infNFe.getAttribute('Id') || '';
            chaveAcesso = onlyDigits(idAttr.replace(/^NFe/i, '')) || onlyDigits(firstText(xmlDoc, ['chNFe']));
            numero = firstText(infNFe, ['nNF']);
            serie = firstText(infNFe, ['serie']);
            dataEmissao = firstText(infNFe, ['dhEmi', 'dEmi']).slice(0, 10);

            const emitNode = infNFe.getElementsByTagNameNS('*', 'emit')[0];
            const destNode = infNFe.getElementsByTagNameNS('*', 'dest')[0];
            const totalNode = infNFe.getElementsByTagNameNS('*', 'ICMSTot')[0];

            emitCnpj = onlyDigits(firstText(emitNode, ['CNPJ', 'CPF']));
            emitNome = firstText(emitNode, ['xNome', 'xFant']);
            emitUf = firstText(emitNode, ['UF']).toUpperCase();

            destCnpj = onlyDigits(firstText(destNode, ['CNPJ', 'CPF']));
            destNome = firstText(destNode, ['xNome']);
            destUf = firstText(destNode, ['UF']).toUpperCase() || emitUf;

            valorTotal = firstNum(totalNode, ['vNF']);

            const tpNF = firstText(infNFe, ['tpNF']);
            const finNFe = firstText(infNFe, ['finNFe']);
            const primeiroCfop = firstText(infNFe, ['CFOP']);

            if (finNFe === '4') {
                direcao = 'devolucao';
                metodoDirecao = 'finNFe=4';
            } else if (tpNF === '0' || /^[123]/.test(primeiroCfop)) {
                direcao = 'entrada';
                metodoDirecao = 'tpNF/CFOP';
            } else {
                direcao = 'saida';
                metodoDirecao = 'tpNF/CFOP';
            }

            // Detecta origem importada (orig 1, 2, 3 ou 8) e extrai alíquota nominal média de ICMS
            const origNodes = infNFe.getElementsByTagNameNS('*', 'orig');
            for (let i = 0; i < origNodes.length; i += 1) {
                if (['1', '2', '3', '8'].includes(origNodes[i].textContent.trim())) {
                    possuiItemImportado = true;
                    break;
                }
            }
            const pIcmsNominal = firstNum(infNFe, ['pICMS']);

            addTributo('ICMS', firstNum(totalNode, ['vICMS']), pIcmsNominal);
            addTributo('ICMS_ST', firstNum(totalNode, ['vST']), 0);
            addTributo('FCP', firstNum(totalNode, ['vFCP']) + firstNum(totalNode, ['vFCPST']), firstNum(infNFe, ['pFCP']));
            addTributo('DIFAL', firstNum(totalNode, ['vICMSUFDest']), 0);
            addTributo('IPI', firstNum(totalNode, ['vIPI']), firstNum(infNFe, ['pIPI']));
            addTributo('II', firstNum(totalNode, ['vII']), 0);
            addTributo('PIS', firstNum(totalNode, ['vPIS']), firstNum(infNFe, ['pPIS']));
            addTributo('COFINS', firstNum(totalNode, ['vCOFINS']), firstNum(infNFe, ['pCOFINS']));

            // Tags da Reforma Tributária 2026+
            const ibsTotal = firstNum(infNFe, ['vIBSTot']) || sumTagValues(infNFe, 'vIBS');
            const cbsTotal = firstNum(infNFe, ['vCBSTot']) || sumTagValues(infNFe, 'vCBS');
            const isTotal = firstNum(infNFe, ['vISTot']) || sumTagValues(infNFe, 'vIS');
            addTributo('IBS', ibsTotal, firstNum(infNFe, ['pIBS']));
            addTributo('CBS', cbsTotal, firstNum(infNFe, ['pCBS']));
            addTributo('IS', isTotal, firstNum(infNFe, ['pIS']));
        } else if (isCte) {
            const infCte = xmlDoc.getElementsByTagNameNS('*', 'infCte')[0];
            tipoNota = 'CT-e (57)';
            const idAttr = infCte.getAttribute('Id') || '';
            chaveAcesso = onlyDigits(idAttr.replace(/^CTe/i, '')) || onlyDigits(firstText(xmlDoc, ['chCTe']));
            numero = firstText(infCte, ['nCT']);
            serie = firstText(infCte, ['serie']);
            dataEmissao = firstText(infCte, ['dhEmi']).slice(0, 10);

            const emitNode = infCte.getElementsByTagNameNS('*', 'emit')[0];
            const destNode = infCte.getElementsByTagNameNS('*', 'dest')[0] || infCte.getElementsByTagNameNS('*', 'rem')[0];

            emitCnpj = onlyDigits(firstText(emitNode, ['CNPJ', 'CPF']));
            emitNome = firstText(emitNode, ['xNome']);
            emitUf = firstText(infCte, ['UFIni']) || firstText(emitNode, ['UF']).toUpperCase();

            destCnpj = onlyDigits(firstText(destNode, ['CNPJ', 'CPF']));
            destNome = firstText(destNode, ['xNome']);
            destUf = firstText(infCte, ['UFFim']) || firstText(destNode, ['UF']).toUpperCase() || emitUf;

            valorTotal = firstNum(infCte, ['vTPrest', 'vRec']);
            direcao = 'entrada';
            metodoDirecao = 'cte_frete';

            addTributo('ICMS', firstNum(infCte, ['vICMS']), firstNum(infCte, ['pICMS']));
            addTributo('IBS', sumTagValues(infCte, 'vIBS'), 0);
            addTributo('CBS', sumTagValues(infCte, 'vCBS'), 0);
        } else if (isNfse) {
            tipoNota = 'NFS-e (Serviço)';
            numero = firstText(xmlDoc, ['Numero', 'nNFSe']);
            dataEmissao = firstText(xmlDoc, ['DataEmissao', 'dhProc']).slice(0, 10);

            const prestNode = xmlDoc.getElementsByTagNameNS('*', 'PrestadorServico')[0] || xmlDoc.getElementsByTagNameNS('*', 'Prestador')[0];
            const tomaNode = xmlDoc.getElementsByTagNameNS('*', 'TomadorServico')[0] || xmlDoc.getElementsByTagNameNS('*', 'Tomador')[0];

            emitCnpj = onlyDigits(firstText(prestNode, ['Cnpj', 'CNPJ', 'Cpf', 'CPF']));
            emitNome = firstText(prestNode, ['RazaoSocial', 'NomeFantasia', 'xNome']);
            emitUf = firstText(prestNode, ['Uf', 'UF']).toUpperCase();

            destCnpj = onlyDigits(firstText(tomaNode, ['Cnpj', 'CNPJ', 'Cpf', 'CPF']));
            destNome = firstText(tomaNode, ['RazaoSocial', 'xNome']);
            destUf = firstText(tomaNode, ['Uf', 'UF']).toUpperCase() || emitUf;

            valorTotal = firstNum(xmlDoc, ['ValorServicos', 'vServ', 'ValorLiquidoNfse']);
            const issRetidoFlag = firstText(xmlDoc, ['IssRetido']);
            const valorIss = firstNum(xmlDoc, ['ValorIss', 'vISSQN']);
            const aliqIss = firstNum(xmlDoc, ['Aliquota', 'pAliq']) * (firstNum(xmlDoc, ['Aliquota']) < 1 ? 100 : 1);

            if (issRetidoFlag === '1' || issRetidoFlag.toLowerCase() === 'true') {
                addTributo('ISS_RET', firstNum(xmlDoc, ['ValorIssRetido']) || valorIss, aliqIss);
            } else {
                addTributo('ISS', valorIss, aliqIss);
            }
            addTributo('PIS', firstNum(xmlDoc, ['ValorPis']), 0);
            addTributo('COFINS', firstNum(xmlDoc, ['ValorCofins']), 0);
            addTributo('IRRF', firstNum(xmlDoc, ['ValorIr']), 0);
            addTributo('CSLL', firstNum(xmlDoc, ['ValorCsll']), 0);
            addTributo('INSS', firstNum(xmlDoc, ['ValorInss']), 0);
            addTributo('IBS', sumTagValues(xmlDoc, 'vIBS'), 0);
            addTributo('CBS', sumTagValues(xmlDoc, 'vCBS'), 0);
        }

        // Refina direção pela empresa dona do painel (quando informada)
        const cnpjRef = onlyDigits(cnpjEmpresaReferencia);
        if (cnpjRef && direcao !== 'devolucao') {
            if (cnpjRef === emitCnpj) {
                direcao = 'saida';
                metodoDirecao = 'cnpj_emitente';
            } else if (cnpjRef === destCnpj) {
                direcao = 'entrada';
                metodoDirecao = 'cnpj_destinatario';
            }
        }

        // Fallback de UF pela chave de 44 dígitos caso o XML não traga <UF>
        if (!emitUf && chaveAcesso.length === 44 && global.PrismaMatrizEstados) {
            const dec = validarChave44(chaveAcesso);
            if (dec.valida) emitUf = dec.ufOrigem;
        }
        if (!destUf) destUf = emitUf;

        const statusInfo = detectarStatusSefazXml(xmlDoc);
        const totalImpostos = tributos.reduce((acc, t) => acc + t.valor, 0);
        const cargaEfetivaPct = valorTotal > 0 ? Number(((totalImpostos / valorTotal) * 100).toFixed(2)) : 0;

        // Conferência automática contra a Matriz dos 27 Estados
        let regraEstadual = null;
        const alertasFiscais = [];
        if (emitUf && destUf && global.PrismaMatrizEstados) {
            regraEstadual = global.PrismaMatrizEstados.calcularRegraEstadual({
                ufOrigem: emitUf,
                ufDestino: destUf,
                produtoImportado: possuiItemImportado,
                anoReferencia: dataEmissao ? parseInt(dataEmissao.slice(0, 4), 10) : 2027
            });

            if (statusInfo.status !== 'autorizada') {
                alertasFiscais.push({
                    nivel: 'critico',
                    titulo: 'Nota ' + statusInfo.status.toUpperCase(),
                    detalhe: statusInfo.motivo + ' — excluída automaticamente da apuração.'
                });
            }

            if (regraEstadual.valido && isNfe) {
                const icmsItem = tributos.find((t) => t.codigo === 'ICMS');
                const esperadoPct = Number((regraEstadual.icmsAplicado * 100).toFixed(2));
                if (icmsItem && icmsItem.aliquotaNominalPct > 0 && Math.abs(icmsItem.aliquotaNominalPct - esperadoPct) >= 1.5) {
                    alertasFiscais.push({
                        nivel: 'atencao',
                        titulo: 'Divergência de alíquota estadual (' + emitUf + ' → ' + destUf + ')',
                        detalhe: 'XML destacou ICMS de ' + icmsItem.aliquotaNominalPct + '%, mas a regra modal para esta rota é ' + esperadoPct + '%.'
                    });
                }
                if (regraEstadual.escopo === 'interestadual' && direcao === 'entrada' && regraEstadual.difal > 0) {
                    const temDifal = tributos.some((t) => t.codigo === 'DIFAL');
                    if (!temDifal) {
                        const difalEstimado = valorTotal * (regraEstadual.difal + regraEstadual.fcp);
                        alertasFiscais.push({
                            nivel: 'info',
                            titulo: 'Compra interestadual sujeita a DIFAL em ' + destUf,
                            detalhe: 'Diferencial estimado de ' + ((regraEstadual.difal + regraEstadual.fcp) * 100).toFixed(1) + '% (' +
                                (global.PrismaConfig ? global.PrismaConfig.fmtBRL(difalEstimado) : difalEstimado.toFixed(2)) + ') caso seja uso/consumo ou ativo.'
                        });
                    }
                }
            }
        }

        const creditoCbsIbs = tributos
            .filter((t) => t.codigo === 'CBS' || t.codigo === 'IBS')
            .reduce((acc, t) => acc + t.valor, 0);

        return {
            isEventoCancelamento: false,
            fileName: fileName || 'nota.xml',
            fileHash: fileHash,
            tipoNota: tipoNota,
            chaveAcesso: chaveAcesso,
            numero: numero || '—',
            serie: serie || '—',
            dataEmissao: dataEmissao || new Date().toISOString().slice(0, 10),
            emitCnpj: emitCnpj,
            emitNome: emitNome || 'Emitente não identificado',
            emitUf: emitUf || '—',
            destCnpj: destCnpj,
            destNome: destNome || 'Destinatário não identificado',
            destUf: destUf || '—',
            direcao: direcao,
            metodoDirecao: metodoDirecao,
            statusSefaz: statusInfo.status,
            motivoStatus: statusInfo.motivo,
            valorTotal: Number(valorTotal.toFixed(2)),
            totalImpostos: Number(totalImpostos.toFixed(2)),
            cargaEfetivaPct: cargaEfetivaPct,
            creditoCbsIbs: Number(creditoCbsIbs.toFixed(2)),
            tributos: tributos,
            regraEstadual: regraEstadual,
            alertasFiscais: alertasFiscais
        };
    }

    async function salvarDiagnosticoNoSupabase(diagnostico, contexto) {
        const db = global.PrismaConfig ? global.PrismaConfig.db : null;
        if (!db) throw new Error('Supabase não inicializado.');

        // Se for evento de cancelamento, atualiza a nota já cadastrada pela chave de 44 dígitos
        if (diagnostico.isEventoCancelamento) {
            if (!diagnostico.chaveAcesso) {
                throw new Error('Evento de cancelamento sem chave de 44 dígitos.');
            }
            const { error } = await db
                .from('documentos_fiscais')
                .update({ status_sefaz: 'cancelada' })
                .eq('chave_acesso', diagnostico.chaveAcesso);
            if (error) throw error;
            return { duplicado: false, cancelamentoAplicado: true };
        }

        const clienteDoc = (contexto && contexto.clienteDoc) ||
            (diagnostico.direcao === 'entrada' ? diagnostico.destCnpj : diagnostico.emitCnpj) ||
            diagnostico.emitCnpj;

        const payload = {
            escritorio_id: (contexto && contexto.escritorioId) || null,
            cliente_doc: clienteDoc,
            valor: diagnostico.valorTotal,
            chave_acesso: diagnostico.chaveAcesso || null,
            direcao: diagnostico.direcao,
            status_sefaz: diagnostico.statusSefaz,
            uf_origem: diagnostico.emitUf !== '—' ? diagnostico.emitUf : null,
            uf_destino: diagnostico.destUf !== '—' ? diagnostico.destUf : null,
            total_impostos: diagnostico.totalImpostos,
            carga_efetiva_pct: diagnostico.cargaEfetivaPct,
            credito_cbs_ibs: diagnostico.creditoCbsIbs,
            file_hash: diagnostico.fileHash,
            detalhamento_impostos: diagnostico.tributos
        };

        const { data, error } = await db
            .from('documentos_fiscais')
            .insert([payload])
            .select()
            .single();

        if (error) {
            // Código 23505 = violação de índice único (deduplicação por hash funcionou)
            if (error.code === '23505') {
                return { duplicado: true, registro: null };
            }
            throw error;
        }

        return { duplicado: false, registro: data };
    }

    global.PrismaDiagnosticador = {
        DICIONARIO_TRIBUTOS: DICIONARIO_TRIBUTOS,
        validarChave44: validarChave44,
        analisarXml: analisarXml,
        salvarDiagnosticoNoSupabase: salvarDiagnosticoNoSupabase
    };
})(window);