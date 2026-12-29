import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useShoppingItems } from '@/hooks/useShoppingItems';
import {
  desfazerImportacao,
  useFavoritosCompras,
  useListasCompras,
  usePrecosPorRede,
  type Favorito,
  type ResultadoImportacao,
} from '@/hooks/useCompras';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useSessao } from '@/context/SessaoContext';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { casa } from '@/constants/casaStyles';
import { Casa, Radius, Sheet, Spacing, TAP_TARGET, shadow } from '@/constants/design';
import { showConfirm } from '@/utils/alert';
import { PriceListView } from '@/components/market/PriceListView';
import { ImportarCsvModal, type ImportacaoConcluida } from '@/components/compras/ImportarCsvModal';
import { FavoritosModal } from '@/components/compras/FavoritosModal';
import { CORREDORES, UNIDADES, gerarCsv, normalizarTexto } from '@/lib/compras/csv';
import { formatarCentavos, parsePrecoCentavos, totalDoItemCentavos } from '@/lib/compras/dinheiro';
import { logCompras, textoDoErro } from '@/lib/compras/erros';
import {
  REDES_PADRAO, agruparPorRede, sugerirMaisBarata, textoParaCompartilhar, totaisDaLista, urlBuscaRede,
} from '@/lib/compras/redes';
import { salvarCsv } from '@/lib/compras/arquivo';
import { abrirEndereco, compartilharTexto } from '@/lib/compras/compartilhar';
import type { ShoppingAisle, ShoppingCategory, ShoppingItem, ShoppingUnit } from '@/types/database';

const CATEGORIES: ShoppingCategory[] = ['Compra do mês', 'Compra da semana', 'Compra de necessidade'];
const TEMPO_DESFAZER_MS = 60000;

type Agrupar = 'nenhum' | 'corredor' | 'rede';

/** Mostra '2 kg' ou '1 un', e anexa o texto que veio do formato antigo. */
function quantityLabel(item: ShoppingItem): string {
  const base = `${String(item.quantity).replace('.', ',')} ${item.unit}`;
  return item.quantityNote ? `${base} · ${item.quantityNote}` : base;
}

export default function MercadoScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { activeProfileId } = useActiveProfile();
  const { perfilDaSessao } = useSessao();
  const pessoaId = perfilDaSessao ?? activeProfileId;
  const pessoaNome = pessoaId ? PERSON_PROFILES[pessoaId].name : '';

  const { listas, criarLista } = useListasCompras();
  const [listaId, setListaId] = useState('mercado');
  const listaAtual = listas.find((l) => l.id === listaId) ?? listas[0];
  const {
    items,
    loading,
    erroEscuta,
    addItem,
    updateItem,
    removeItem,
    toggleCollected,
    clearCollected,
  } = useShoppingItems(listaId);
  const { favoritos, registrarUso, alternarFavorito } = useFavoritosCompras();
  const { registros: registrosPreco, anotarPreco } = usePrecosPorRede();

  const [modalVisible, setModalVisible] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formQuantity, setFormQuantity] = useState('1');
  const [formUnit, setFormUnit] = useState<ShoppingUnit>('un');
  const [formCategory, setFormCategory] = useState<ShoppingCategory>('Compra da semana');
  const [formAisle, setFormAisle] = useState<ShoppingAisle>('Outros');
  const [formPreco, setFormPreco] = useState('');
  const [formRede, setFormRede] = useState('');
  const [formObs, setFormObs] = useState('');
  const [duplicadoConfirmado, setDuplicadoConfirmado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);

  const [isShoppingMode, setIsShoppingMode] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(new Set(CATEGORIES));
  const [completionModalVisible, setCompletionModalVisible] = useState(false);
  // 'lista' = o que falta comprar; 'precos' = quanto custa em cada mercado.
  const [view, setView] = useState<'lista' | 'precos'>('lista');
  const [agrupar, setAgrupar] = useState<Agrupar>('nenhum');
  const [importarAberto, setImportarAberto] = useState(false);
  const [favoritosAberto, setFavoritosAberto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [desfazer, setDesfazer] = useState<(ImportacaoConcluida & { desfeito?: boolean }) | null>(null);

  // A importação some do aviso sozinha depois de 1 minuto.
  useEffect(() => {
    if (!desfazer) return;
    const t = setTimeout(() => setDesfazer(null), TEMPO_DESFAZER_MS);
    return () => clearTimeout(t);
  }, [desfazer]);

  const executar = useCallback(async (contexto: string, fn: () => Promise<void>): Promise<boolean> => {
    try {
      await fn();
      setAviso(null);
      return true;
    } catch (e) {
      setAviso(textoDoErro(logCompras(contexto, e)));
      return false;
    }
  }, []);

  const filteredItems = useMemo(
    () => items.filter(item => selectedCategories.has(item.category)),
    [items, selectedCategories]
  );
  const itemsCollected = filteredItems.filter(item => item.collected);

  const totais = useMemo(() => totaisDaLista(filteredItems.map(i => ({ quantity: i.quantity, priceCents: i.priceCents ?? null }))), [filteredItems]);
  const totalNoCarrinho = useMemo(
    () => itemsCollected.reduce((soma, i) => soma + totalDoItemCentavos(i.priceCents, i.quantity), 0),
    [itemsCollected]
  );

  const nomesNaLista = useMemo(() => new Set(items.map(i => normalizarTexto(i.product))), [items]);

  const grupos = useMemo(() => {
    if (agrupar === 'rede') return agruparPorRede(filteredItems).map(g => ({ titulo: g.rede, itens: g.itens }));
    if (agrupar === 'corredor') {
      return CORREDORES
        .map(c => ({ titulo: c as string, itens: filteredItems.filter(i => i.aisle === c) }))
        .filter(g => g.itens.length > 0);
    }
    return [{ titulo: '', itens: filteredItems }];
  }, [agrupar, filteredItems]);

  const parsedQuantity = Number(formQuantity.replace(',', '.'));
  const quantityValid = Number.isFinite(parsedQuantity) && parsedQuantity > 0;
  const precoParseado = parsePrecoCentavos(formPreco);
  const precoValido = precoParseado !== undefined;
  const formValid = formName.trim().length > 0 && quantityValid && precoValido && !salvando;

  const itemDuplicado = useMemo(() => {
    if (editingItemId || !formName.trim()) return null;
    return items.find(i => normalizarTexto(i.product) === normalizarTexto(formName)) ?? null;
  }, [items, formName, editingItemId]);

  const limparFormulario = () => {
    setEditingItemId(null);
    setFormName('');
    setFormQuantity('1');
    setFormUnit('un');
    setFormCategory('Compra da semana');
    setFormAisle('Outros');
    setFormPreco('');
    setFormRede('');
    setFormObs('');
    setDuplicadoConfirmado(false);
  };

  const handleAddItem = async () => {
    if (!formValid || !pessoaId || salvandoRef.current) return;
    // Aviso de item repetido: o primeiro toque avisa, o segundo confirma.
    if (itemDuplicado && !duplicadoConfirmado) {
      setDuplicadoConfirmado(true);
      return;
    }
    salvandoRef.current = true;
    setSalvando(true);
    const priceCents = precoParseado ?? null;
    const rede = formRede.trim() || null;
    const payload = {
      product: formName.trim(),
      quantity: parsedQuantity,
      unit: formUnit,
      category: formCategory,
      aisle: formAisle,
      gtin: null,
      brand: null,
      priceCents,
      observacao: formObs.trim() || null,
      targetMarket: rede,
    };

    const ok = await executar('salvar item', async () => {
      if (editingItemId) await updateItem(editingItemId, payload);
      else await addItem(payload, pessoaId, pessoaNome);
    });
    if (ok) {
      if (!editingItemId) {
        void registrarUso({ product: payload.product, unit: payload.unit, aisle: payload.aisle, quantity: payload.quantity });
      }
      // Preço anotado numa rede entra no histórico (é o que alimenta "mais barato").
      if (priceCents != null && rede) {
        await executar('anotar preco', () =>
          anotarPreco({ product: payload.product, unit: payload.unit, rede, priceCents, pessoa: pessoaId, pessoaNome })
        );
      }
      setModalVisible(false);
      limparFormulario();
    }
    salvandoRef.current = false;
    setSalvando(false);
  };

  const handleDeleteItem = (item: ShoppingItem) => {
    showConfirm(
      {
        title: 'Excluir item',
        message: `Excluir "${item.product}" da lista? Isso não tem como desfazer.`,
        confirmText: 'Excluir',
        destructive: true,
      },
      () => { void executar('excluir item', () => removeItem(item.id)); }
    );
  };

  const handleToggleItem = async (item: ShoppingItem) => {
    if (!pessoaId) return;
    try { void Haptics.selectionAsync(); } catch { /* sem vibração na web */ }
    const ok = await executar('marcar item', () => toggleCollected(item, pessoaId, pessoaNome));
    if (!ok) return;

    // Só comemora quando o item marcado foi o último que faltava.
    const remaining = filteredItems.filter(i => i.id !== item.id && !i.collected);
    if (!item.collected && remaining.length === 0) {
      setTimeout(() => setCompletionModalVisible(true), 300);
    }
  };

  const openEditModal = (item: ShoppingItem) => {
    limparFormulario();
    setEditingItemId(item.id);
    setFormName(item.product);
    setFormQuantity(String(item.quantity).replace('.', ','));
    setFormUnit(item.unit);
    setFormCategory(item.category);
    setFormAisle(item.aisle);
    setFormPreco(item.priceCents != null ? formatarCentavos(item.priceCents).replace('R$ ', '') : '');
    setFormRede(item.targetMarket ?? '');
    setFormObs(item.observacao ?? '');
    setModalVisible(true);
  };

  const openNewModal = () => {
    limparFormulario();
    setModalVisible(true);
  };

  const toggleCategory = (category: string) => {
    const next = new Set(selectedCategories);
    if (next.has(category)) next.delete(category);
    else next.add(category);
    setSelectedCategories(next);
  };

  const resetCollected = async () => {
    await executar('limpar marcados', () => clearCollected(filteredItems.filter(i => i.collected).map(i => i.id)));
    setCompletionModalVisible(false);
    setIsShoppingMode(false);
  };

  // --- Favoritos ---------------------------------------------------------
  const adicionarDoHistorico = async (f: Favorito) => {
    if (!pessoaId) return;
    const inserir = async () => {
      const ok = await executar('adicionar favorito', () =>
        addItem(
          { product: f.product, quantity: f.quantity, unit: f.unit, category: 'Compra da semana', aisle: f.aisle, gtin: null, brand: null },
          pessoaId,
          pessoaNome
        )
      );
      if (ok) void registrarUso({ product: f.product, unit: f.unit, aisle: f.aisle, quantity: f.quantity });
    };
    if (nomesNaLista.has(normalizarTexto(f.product))) {
      showConfirm(
        { title: 'Já está na lista', message: `"${f.product}" já está na lista. Adicionar mesmo assim?`, confirmText: 'Adicionar' },
        () => { void inserir(); }
      );
    } else {
      await inserir();
    }
  };

  // --- Exportar, compartilhar, desfazer ----------------------------------
  const exportarCsv = async () => {
    const hoje = new Date().toISOString().slice(0, 10);
    await executar('exportar csv', () =>
      salvarCsv(
        `lista-de-compras-${hoje}.csv`,
        gerarCsv(items.map(i => ({
          product: i.product, quantity: i.quantity, unit: i.unit, aisle: i.aisle,
          priceCents: i.priceCents ?? null, rede: i.targetMarket, observacao: i.observacao ?? null,
        })))
      )
    );
  };

  const compartilharLista = async () => {
    const texto = textoParaCompartilhar(listaAtual?.nome ?? 'Mercado', items.map(i => ({
      product: i.product, quantity: i.quantity, unit: i.unit, aisle: i.aisle,
      targetMarket: i.targetMarket, priceCents: i.priceCents ?? null, collected: i.collected,
    })));
    await executar('compartilhar lista', () => compartilharTexto(texto));
  };

  const concluirImportacao = (r: ImportacaoConcluida) => {
    setListaId(r.listId);
    setDesfazer(r);
  };

  const desfazerUltimaImportacao = async () => {
    if (!desfazer) return;
    const { listId, resultado } = desfazer;
    const ok = await executar('desfazer importacao', () => desfazerImportacao(listId, resultado as ResultadoImportacao));
    if (ok) setDesfazer({ ...desfazer, desfeito: true, resumo: 'Importação desfeita.' });
  };

  const renderItem = (item: ShoppingItem) => {
    const sugestao = sugerirMaisBarata(registrosPreco, normalizarTexto(item.product), item.unit);
    const redeBusca = item.targetMarket ?? sugestao?.rede ?? null;
    const total = item.priceCents != null ? totalDoItemCentavos(item.priceCents, item.quantity) : null;
    return (
      <TouchableOpacity
        key={item.id}
        style={[styles.itemCard, item.collected && styles.itemCardCollected]}
        onPress={() => isShoppingMode && handleToggleItem(item)}
        activeOpacity={isShoppingMode ? 0.7 : 1}
        accessibilityRole={isShoppingMode ? 'checkbox' : undefined}
        accessibilityState={isShoppingMode ? { checked: item.collected } : undefined}
        accessibilityLabel={`${item.product}, ${quantityLabel(item)}${item.collected ? ', já no carrinho' : ''}`}
      >
        {isShoppingMode && (
          <View style={[styles.checkbox, item.collected && styles.checkboxDone]}>
            {item.collected && <Text style={styles.checkmark}>✓</Text>}
          </View>
        )}
        <View style={styles.itemInfo}>
          <Text style={[styles.itemName, item.collected && styles.itemNameCollected]}>{item.product}</Text>
          <View style={styles.itemMeta}>
            <Text style={styles.itemQuantity}>{quantityLabel(item)}</Text>
            <Text style={styles.itemCategory}>{item.aisle !== 'Outros' ? item.aisle : item.category}</Text>
            {total != null ? <Text style={styles.itemQuantity}>{formatarCentavos(total)}</Text> : null}
          </View>
          {item.targetMarket ? <Text style={styles.itemCategory}>Rede: {item.targetMarket}</Text> : null}
          {item.observacao ? <Text style={styles.itemCategory}>{item.observacao}</Text> : null}
          {item.collected && item.collectedByName ? (
            <Text style={styles.itemCollectedBy}>pego por {item.collectedByName}</Text>
          ) : null}
          {!isShoppingMode && !item.collected && sugestao ? (
            <TouchableOpacity
              style={styles.sugestao}
              onPress={() => { void executar('escolher rede', () => updateItem(item.id, { targetMarket: sugestao.rede })); }}
              accessibilityRole="button"
              accessibilityLabel={`Mais barato na ${sugestao.rede} por ${formatarCentavos(sugestao.precoUnitarioCentavos)}. Toque para usar essa rede`}
            >
              <Text style={styles.sugestaoTexto}>
                Mais barato: {sugestao.rede} {formatarCentavos(sugestao.precoUnitarioCentavos)}
                {item.targetMarket === sugestao.rede ? ' (escolhida)' : ' · usar'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {!isShoppingMode && (
          <View style={styles.itemActions}>
            {redeBusca ? (
              <TouchableOpacity
                onPress={() => { void executar('abrir busca', () => abrirEndereco(urlBuscaRede(redeBusca, item.product))); }}
                style={styles.itemActionBtn}
                accessibilityRole="button"
                accessibilityLabel={`Buscar ${item.product} no site da ${redeBusca}`}
              >
                <Text style={styles.itemActionIcon}>🔎</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={() => openEditModal(item)} style={styles.itemActionBtn} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={`Editar ${item.product}`}>
              <Text style={styles.itemActionIcon}>✏️</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleDeleteItem(item)} style={styles.itemActionBtn} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={`Excluir ${item.product}`}>
              <Text style={styles.itemActionIcon}>🗑️</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={casa.container}>
      <View style={[casa.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity style={casa.iconBtn} onPress={() => router.back()} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Voltar">
          <Text style={casa.iconBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={casa.headerTitleCentered} numberOfLines={1}>{listaAtual?.id === 'mercado' ? 'Mercado' : listaAtual?.nome}</Text>
        {view === 'lista' ? (
          <TouchableOpacity style={casa.addBtn} onPress={openNewModal} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Adicionar item">
            <Text style={casa.addIcon}>+</Text>
          </TouchableOpacity>
        ) : (
          // Mantém o título centralizado quando o + não aparece.
          <View style={styles.addBtnSpacer} />
        )}
      </View>

      <View style={styles.viewSwitch}>
        <TouchableOpacity
          style={[styles.viewSwitchBtn, view === 'lista' && styles.viewSwitchBtnActive]}
          onPress={() => setView('lista')}
          activeOpacity={0.8}
          accessibilityRole="tab"
          accessibilityState={{ selected: view === 'lista' }}
        >
          <Text style={[styles.viewSwitchText, view === 'lista' && styles.viewSwitchTextActive]}>
            🛒  Lista
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.viewSwitchBtn, view === 'precos' && styles.viewSwitchBtnActive]}
          onPress={() => setView('precos')}
          activeOpacity={0.8}
          accessibilityRole="tab"
          accessibilityState={{ selected: view === 'precos' }}
        >
          <Text style={[styles.viewSwitchText, view === 'precos' && styles.viewSwitchTextActive]}>
            🏷️  Preços
          </Text>
        </TouchableOpacity>
      </View>

      {aviso ? (
        <TouchableOpacity style={styles.avisoErro} onPress={() => setAviso(null)} accessibilityRole="alert" accessibilityLiveRegion="assertive" accessibilityLabel={`${aviso}. Toque para fechar`}>
          <Text style={styles.avisoErroTexto}>{aviso}</Text>
        </TouchableOpacity>
      ) : null}

      {view === 'precos' ? (
        <PriceListView bottomInset={insets.bottom} />
      ) : (
        <>
        {listas.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesScroll} contentContainerStyle={styles.categoriesContent}>
            {listas.map(l => (
              <TouchableOpacity
                key={l.id}
                style={[casa.chip, styles.alvoChip, listaId === l.id && casa.chipActive]}
                onPress={() => setListaId(l.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: listaId === l.id }}
                accessibilityLabel={`Lista ${l.nome}`}
              >
                <Text style={[casa.chipText, listaId === l.id && casa.chipTextActive]}>{l.nome}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesScroll} contentContainerStyle={styles.categoriesContent}>
          <Acao rotulo="Importar CSV" onPress={() => setImportarAberto(true)} />
          <Acao rotulo="Exportar CSV" onPress={exportarCsv} />
          <Acao rotulo="Favoritos" onPress={() => setFavoritosAberto(true)} />
          <Acao rotulo="Enviar no WhatsApp" onPress={compartilharLista} />
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesScroll} contentContainerStyle={styles.categoriesContent}>
          {CATEGORIES.map(category => (
            <TouchableOpacity
              key={category}
              style={[casa.chip, styles.alvoChip, selectedCategories.has(category) && casa.chipActive]}
              onPress={() => toggleCategory(category)}
              activeOpacity={0.75}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selectedCategories.has(category) }}
              accessibilityLabel={category}
            >
              <Text style={[casa.chipText, selectedCategories.has(category) && casa.chipTextActive]}>{category}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesScroll} contentContainerStyle={styles.categoriesContent}>
          {(['nenhum', 'corredor', 'rede'] as Agrupar[]).map(a => (
            <TouchableOpacity
              key={a}
              style={[casa.chip, styles.alvoChip, agrupar === a && casa.chipActive]}
              onPress={() => setAgrupar(a)}
              accessibilityRole="radio"
              accessibilityState={{ selected: agrupar === a }}
              accessibilityLabel={a === 'nenhum' ? 'Sem agrupar' : `Agrupar por ${a}`}
            >
              <Text style={[casa.chipText, agrupar === a && casa.chipTextActive]}>
                {a === 'nenhum' ? 'Sem agrupar' : a === 'corredor' ? 'Por corredor' : 'Por rede'}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {desfazer ? (
          <View style={styles.bannerImport} accessibilityLiveRegion="polite">
            <Text style={styles.bannerTexto}>{desfazer.resumo}</Text>
            {!desfazer.desfeito ? (
              <TouchableOpacity style={styles.bannerBtn} onPress={desfazerUltimaImportacao} accessibilityRole="button" accessibilityLabel="Desfazer importação">
                <Text style={styles.bannerBtnTexto}>Desfazer importação</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        <View style={styles.modeContainer}>
          <TouchableOpacity
            style={[styles.modeButton, isShoppingMode && styles.modeButtonActive]}
            onPress={() => setIsShoppingMode(!isShoppingMode)}
            activeOpacity={0.8}
            accessibilityRole="switch"
            accessibilityState={{ checked: isShoppingMode }}
          >
            <Text style={[styles.modeButtonText, isShoppingMode && styles.modeButtonTextActive]}>
              {isShoppingMode ? '✓ Estou no Mercado' : 'Estou no Mercado'}
            </Text>
          </TouchableOpacity>

          {isShoppingMode && filteredItems.length > 0 && (
            <View style={styles.progressContainer}>
              <Text style={styles.progressText}>{itemsCollected.length} de {filteredItems.length} itens coletados</Text>
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: `${(itemsCollected.length / filteredItems.length) * 100}%` }]} />
              </View>
            </View>
          )}

          {filteredItems.length > 0 && (
            <View accessibilityLiveRegion="polite">
              <Text style={styles.progressText}>
                Total estimado: {formatarCentavos(totais.totalCentavos)}
                {totais.semPreco > 0 ? ` (${totais.semPreco} sem preço)` : ''}
              </Text>
              {isShoppingMode ? <Text style={styles.progressText}>No carrinho: {formatarCentavos(totalNoCarrinho)}</Text> : null}
            </View>
          )}
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false}>
          {erroEscuta ? (
            <View style={styles.avisoInline} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Text style={styles.avisoErroTexto}>Não consegui carregar a lista. Confira a internet e tente de novo. ({erroEscuta})</Text>
            </View>
          ) : null}
          {loading ? (
            <View accessibilityLabel="Carregando a lista" accessibilityRole="progressbar">
              {[0, 1, 2, 3].map(n => <View key={n} style={styles.esqueleto} />)}
            </View>
          ) : filteredItems.length === 0 ? (
            <View style={casa.emptyState}>
              <Text style={styles.emptyIcon}>🛒</Text>
              <Text style={casa.emptyText}>
                {items.length === 0 ? 'Nenhum item na lista ainda' : 'Nenhum item nessas categorias'}
              </Text>
              <Text style={[casa.emptySubtext, styles.emptyEnsina]}>
                {items.length === 0
                  ? 'Toque no + para adicionar o primeiro. Em Favoritos você coloca de novo o que já comprou. Em Importar CSV você traz uma lista inteira de uma planilha.'
                  : 'Ative outra categoria acima'}
              </Text>
            </View>
          ) : (
            grupos.map(g => (
              <View key={g.titulo || 'todos'}>
                {g.titulo ? <Text style={styles.grupoTitulo} accessibilityRole="header">{g.titulo} ({g.itens.length})</Text> : null}
                {g.itens.map(renderItem)}
              </View>
            ))
          )}
        </ScrollView>
        </>
      )}

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={casa.modalOverlay}>
          <View style={casa.modalContent}>
            <View style={casa.modalGrabber} />
            <View style={casa.modalHeader}>
              <Text style={casa.modalTitle}>{editingItemId ? 'Editar item' : 'Novo item'}</Text>
              <TouchableOpacity style={styles.fecharAlvo} onPress={() => setModalVisible(false)} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel="Fechar">
                <Text style={casa.closeModalIcon}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={casa.modalBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={casa.formGroup}>
                <Text style={casa.formLabel}>Produto *</Text>
                <TextInput
                  style={casa.formInput}
                  placeholder="Ex: arroz, leite..."
                  value={formName}
                  onChangeText={(t) => { setFormName(t); setDuplicadoConfirmado(false); }}
                  placeholderTextColor={Sheet.placeholder}
                  accessibilityLabel="Nome do produto"
                />
                {!formName.trim() && <Text style={styles.fieldHint}>O nome do produto é obrigatório.</Text>}
                {itemDuplicado ? (
                  <View style={styles.avisoInline} accessibilityLiveRegion="polite">
                    <Text style={styles.avisoDupTexto}>
                      Já tem &quot;{itemDuplicado.product}&quot; na lista ({quantityLabel(itemDuplicado)}).
                      {duplicadoConfirmado ? ' Toque em Salvar de novo para adicionar mesmo assim.' : ''}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.quantityRow}>
                <View style={styles.quantityField}>
                  <Text style={casa.formLabel}>Quantidade *</Text>
                  <TextInput
                    style={casa.formInput}
                    placeholder="1"
                    value={formQuantity}
                    onChangeText={setFormQuantity}
                    keyboardType="decimal-pad"
                    placeholderTextColor={Sheet.placeholder}
                    accessibilityLabel="Quantidade"
                  />
                </View>
                <View style={styles.quantityField}>
                  <Text style={casa.formLabel}>Preço por {formUnit}</Text>
                  <TextInput
                    style={casa.formInput}
                    placeholder="12,90"
                    value={formPreco}
                    onChangeText={setFormPreco}
                    keyboardType="decimal-pad"
                    placeholderTextColor={Sheet.placeholder}
                    accessibilityLabel={`Preço por ${formUnit} em reais`}
                  />
                </View>
              </View>
              {!quantityValid && <Text style={styles.fieldHint}>Informe um número maior que zero.</Text>}
              {!precoValido && <Text style={styles.fieldHint}>Preço inválido. Use algo como 12,90.</Text>}

              <View style={casa.formGroup}>
                <Text style={casa.formLabel}>Unidade</Text>
                <View style={styles.optionRow}>
                  {UNIDADES.map(unit => (
                    <TouchableOpacity
                      key={unit}
                      style={[casa.sheetChip, styles.chipAlvo, formUnit === unit && casa.sheetChipActive]}
                      onPress={() => setFormUnit(unit)}
                      activeOpacity={0.75}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: formUnit === unit }}
                      accessibilityLabel={unit}
                    >
                      <Text style={[casa.sheetChipText, formUnit === unit && casa.sheetChipTextActive]}>{unit}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={casa.formGroup}>
                <Text style={casa.formLabel}>Corredor</Text>
                <View style={styles.optionRow}>
                  {CORREDORES.map(c => (
                    <TouchableOpacity
                      key={c}
                      style={[casa.sheetChip, styles.chipAlvo, formAisle === c && casa.sheetChipActive]}
                      onPress={() => setFormAisle(c)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: formAisle === c }}
                      accessibilityLabel={`Corredor ${c}`}
                    >
                      <Text style={[casa.sheetChipText, formAisle === c && casa.sheetChipTextActive]}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={casa.formGroup}>
                <Text style={casa.formLabel}>Categoria da compra</Text>
                <View style={styles.optionRow}>
                  {CATEGORIES.map(cat => (
                    <TouchableOpacity
                      key={cat}
                      style={[casa.sheetChip, styles.chipAlvo, formCategory === cat && casa.sheetChipActive]}
                      onPress={() => setFormCategory(cat)}
                      activeOpacity={0.75}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: formCategory === cat }}
                      accessibilityLabel={cat}
                    >
                      <Text style={[casa.sheetChipText, formCategory === cat && casa.sheetChipTextActive]}>{cat}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={casa.formGroup}>
                <Text style={casa.formLabel}>Rede (onde comprar)</Text>
                <View style={styles.optionRow}>
                  {REDES_PADRAO.map(r => (
                    <TouchableOpacity
                      key={r.nome}
                      style={[casa.sheetChip, styles.chipAlvo, normalizarTexto(formRede) === normalizarTexto(r.nome) && casa.sheetChipActive]}
                      onPress={() => setFormRede(normalizarTexto(formRede) === normalizarTexto(r.nome) ? '' : r.nome)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: normalizarTexto(formRede) === normalizarTexto(r.nome) }}
                      accessibilityLabel={`Rede ${r.nome}`}
                    >
                      <Text style={[casa.sheetChipText, normalizarTexto(formRede) === normalizarTexto(r.nome) && casa.sheetChipTextActive]}>{r.nome}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={[casa.formInput, { marginTop: Spacing.sm }]}
                  placeholder="Outra rede (digite o nome)"
                  value={formRede}
                  onChangeText={setFormRede}
                  maxLength={100}
                  placeholderTextColor={Sheet.placeholder}
                  accessibilityLabel="Nome da rede"
                />
                <Text style={styles.fieldHintFixo}>Com preço e rede, o app guarda o histórico e sugere a rede mais barata.</Text>
              </View>

              <View style={casa.formGroup}>
                <Text style={casa.formLabel}>Observação</Text>
                <TextInput
                  style={casa.formInput}
                  placeholder="Ex: marca, tipo, tamanho"
                  value={formObs}
                  onChangeText={setFormObs}
                  maxLength={300}
                  placeholderTextColor={Sheet.placeholder}
                  accessibilityLabel="Observação"
                />
              </View>
            </ScrollView>
            <View style={casa.modalActions}>
              <TouchableOpacity style={[casa.cancelBtn, styles.alvoBotao]} onPress={() => setModalVisible(false)} activeOpacity={0.7} accessibilityRole="button">
                <Text style={casa.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[casa.confirmBtn, styles.alvoBotao, !formValid && styles.confirmBtnDisabled]}
                onPress={handleAddItem}
                disabled={!formValid}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityState={{ disabled: !formValid }}
              >
                <Text style={casa.confirmBtnText}>
                  {salvando ? 'Salvando...' : itemDuplicado && duplicadoConfirmado ? 'Salvar mesmo assim' : 'Salvar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={completionModalVisible} transparent animationType="fade" onRequestClose={() => setCompletionModalVisible(false)}>
        <View style={styles.completionOverlay}>
          <View style={styles.completionModal}>
            <Text style={styles.completionEmoji}>🎉</Text>
            <Text style={styles.completionTitle}>Parabéns!</Text>
            <Text style={styles.completionText}>Todos os itens foram colocados no carrinho!</Text>
            <TouchableOpacity style={styles.completionBtn} onPress={resetCollected} activeOpacity={0.85}>
              <Text style={casa.confirmBtnText}>Pronto</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ImportarCsvModal
        visible={importarAberto}
        onClose={() => setImportarAberto(false)}
        listaAtual={listaAtual ?? { id: 'mercado', nome: 'Mercado' }}
        itens={items}
        pessoa={pessoaId ? { id: pessoaId, nome: pessoaNome } : null}
        criarLista={async () => {
          const nova = await criarLista();
          return nova;
        }}
        onConcluido={concluirImportacao}
      />

      <FavoritosModal
        visible={favoritosAberto}
        onClose={() => setFavoritosAberto(false)}
        favoritos={favoritos}
        jaNaLista={nomesNaLista}
        normalizar={normalizarTexto}
        onAdicionar={adicionarDoHistorico}
        onAlternarFavorito={(f) => { void executar('favoritar', () => alternarFavorito(f)); }}
      />
    </View>
  );
}

function Acao({ rotulo, onPress }: { rotulo: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[casa.chip, styles.alvoChip]}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
    >
      <Text style={casa.chipText}>{rotulo}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  /** Reserva a largura do botão "+" quando ele não é exibido, para o
   *  título continuar no centro exato da barra. */
  addBtnSpacer: { width: 40 },
  alvoChip: { minHeight: TAP_TARGET, justifyContent: 'center' },
  chipAlvo: { minHeight: TAP_TARGET, justifyContent: 'center' },
  alvoBotao: { minHeight: TAP_TARGET },
  fecharAlvo: { width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' },
  viewSwitch: { flexDirection: 'row', gap: Spacing.sm, paddingHorizontal: Spacing.xl, paddingBottom: Spacing.sm + 2 },
  viewSwitchBtn: {
    flex: 1,
    minHeight: TAP_TARGET,
    paddingVertical: Spacing.md - 1,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Casa.chipIdle,
  },
  viewSwitchBtnActive: { backgroundColor: Casa.surfaceWarm },
  viewSwitchText: { fontSize: 13, fontWeight: '600', color: Casa.inkMuted },
  viewSwitchTextActive: { color: Casa.ink, fontWeight: '700' },
  categoriesScroll: { flexGrow: 0 },
  categoriesContent: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.sm, gap: Spacing.sm },
  modeContainer: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.sm, gap: Spacing.md },
  modeButton: {
    backgroundColor: Casa.surfaceWarm,
    minHeight: TAP_TARGET,
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  modeButtonActive: { backgroundColor: Casa.accent, borderColor: Casa.accent },
  modeButtonText: { fontSize: 14, fontWeight: '700', color: Casa.ink },
  modeButtonTextActive: { color: Casa.onAccent },
  progressContainer: { gap: Spacing.sm - 2 },
  progressText: { fontSize: 12, color: Casa.ink, fontWeight: '600' },
  progressBar: { height: 8, backgroundColor: 'rgba(42, 32, 24, 0.14)', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: Casa.accent },
  content: { flex: 1 },
  contentInner: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg, paddingBottom: Spacing.xxxl },
  emptyIcon: { fontSize: 32, lineHeight: 38, marginBottom: Spacing.md, opacity: 0.6 },
  emptyEnsina: { textAlign: 'center', lineHeight: 18, paddingHorizontal: Spacing.lg },
  esqueleto: { height: 62, borderRadius: Radius.md, backgroundColor: Casa.surfaceSunken, marginBottom: Spacing.sm + 2, opacity: 0.7 },
  grupoTitulo: { fontSize: 13, fontWeight: '700', color: Casa.ink, marginBottom: Spacing.sm, marginTop: Spacing.sm },
  avisoErro: { marginHorizontal: Spacing.xl, marginBottom: Spacing.sm, backgroundColor: Casa.surface, borderLeftWidth: 4, borderLeftColor: Casa.danger, borderRadius: Radius.sm, padding: Spacing.md, minHeight: TAP_TARGET, justifyContent: 'center' },
  avisoErroTexto: { fontSize: 13, color: Casa.danger, fontWeight: '600', lineHeight: 18 },
  avisoInline: { backgroundColor: Casa.surface, borderLeftWidth: 4, borderLeftColor: Casa.accent, borderRadius: Radius.sm, padding: Spacing.md, marginTop: Spacing.sm, marginBottom: Spacing.md },
  avisoDupTexto: { fontSize: 13, color: Casa.ink, fontWeight: '600', lineHeight: 18 },
  bannerImport: { marginHorizontal: Spacing.xl, marginTop: Spacing.xs, backgroundColor: Casa.surface, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm, ...shadow(1) },
  bannerTexto: { fontSize: 13, fontWeight: '600', color: Casa.ink },
  bannerBtn: { minHeight: TAP_TARGET, borderRadius: Radius.md, borderWidth: 1, borderColor: Casa.accent, alignItems: 'center', justifyContent: 'center' },
  bannerBtnTexto: { fontSize: 14, fontWeight: '700', color: Casa.accent },
  sugestao: { minHeight: TAP_TARGET - 8, justifyContent: 'center' },
  sugestaoTexto: { fontSize: 12, fontWeight: '700', color: Casa.accent },
  itemCard: {
    backgroundColor: Casa.surface,
    borderRadius: Radius.md,
    minHeight: TAP_TARGET + 12,
    paddingVertical: Spacing.md + 2,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    marginBottom: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    ...shadow(1),
  },
  itemCardCollected: { backgroundColor: Casa.surfaceSunken },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Casa.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxDone: { backgroundColor: Casa.accent },
  checkmark: { fontSize: 14, lineHeight: 16, color: Casa.onAccent, fontWeight: '700' },
  itemInfo: { flex: 1, gap: 3 },
  itemName: { fontSize: 16, fontWeight: '600', color: Casa.ink },
  itemNameCollected: { color: Casa.inkFaint, textDecorationLine: 'line-through' },
  itemMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.sm },
  itemQuantity: { fontSize: 12, color: Casa.inkMuted, fontWeight: '600' },
  itemCategory: { fontSize: 11, color: Casa.inkMuted },
  itemCollectedBy: { fontSize: 11, color: Casa.inkMuted, fontStyle: 'italic' },
  itemActions: { flexDirection: 'row', alignItems: 'center' },
  itemActionBtn: { width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' },
  itemActionIcon: { fontSize: 16, lineHeight: 20 },
  quantityRow: { flexDirection: 'row', gap: Spacing.md },
  quantityField: { flex: 1, marginBottom: Spacing.lg },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  fieldHint: { fontSize: 12, color: Sheet.muted, marginTop: -Spacing.md, marginBottom: Spacing.md },
  fieldHintFixo: { fontSize: 12, color: Sheet.muted, marginTop: Spacing.sm },
  confirmBtnDisabled: { opacity: 0.45 },
  completionOverlay: { flex: 1, backgroundColor: Sheet.scrim, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  completionModal: {
    backgroundColor: Sheet.surface,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.xxxl,
    paddingHorizontal: Spacing.xxl,
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    ...shadow(3),
  },
  completionEmoji: { fontSize: 52, lineHeight: 62, marginBottom: Spacing.lg },
  completionTitle: { fontSize: 22, fontWeight: '700', color: Sheet.title, marginBottom: Spacing.sm },
  completionText: { fontSize: 14, color: Sheet.muted, textAlign: 'center', marginBottom: Spacing.xl, lineHeight: 20 },
  completionBtn: {
    backgroundColor: Casa.accent,
    minHeight: TAP_TARGET,
    paddingHorizontal: Spacing.xxxl,
    paddingVertical: Spacing.md + 2,
    borderRadius: Radius.md,
    ...shadow(1),
  },
});
