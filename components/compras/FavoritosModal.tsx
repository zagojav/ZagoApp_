import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { casa } from '@/constants/casaStyles';
import { Casa, Radius, Sheet, Spacing, TAP_TARGET } from '@/constants/design';
import type { Favorito } from '@/hooks/useCompras';

interface Props {
  visible: boolean;
  onClose: () => void;
  favoritos: Favorito[];
  /** Nomes (sem acento) que já estão na lista, para marcar "já na lista". */
  jaNaLista: Set<string>;
  normalizar: (t: string) => string;
  onAdicionar: (f: Favorito) => void;
  onAlternarFavorito: (f: Favorito) => void;
}

/** Favoritos e produtos já comprados antes, para colocar na lista com um toque. */
export function FavoritosModal({ visible, onClose, favoritos, jaNaLista, normalizar, onAdicionar, onAlternarFavorito }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={casa.modalOverlay}>
        <View style={casa.modalContent}>
          <View style={casa.modalGrabber} />
          <View style={casa.modalHeader}>
            <Text style={casa.modalTitle} accessibilityRole="header">Favoritos e recentes</Text>
            <TouchableOpacity style={styles.fechar} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fechar">
              <Text style={casa.closeModalIcon}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={casa.modalBody}>
            {favoritos.length === 0 ? (
              <View style={styles.vazio}>
                <Text style={styles.vazioTitulo}>Nada por aqui ainda</Text>
                <Text style={styles.vazioTexto}>
                  Todo produto que você coloca na lista aparece aqui depois. Toque na estrela para fixar os que
                  você compra sempre. Toque no nome para colocar de novo na lista.
                </Text>
              </View>
            ) : (
              favoritos.map((f) => {
                const naLista = jaNaLista.has(normalizar(f.product));
                return (
                  <View key={f.id} style={styles.linha}>
                    <TouchableOpacity
                      style={styles.nomeArea}
                      onPress={() => onAdicionar(f)}
                      accessibilityRole="button"
                      accessibilityLabel={`Colocar ${f.product} na lista${naLista ? ', já está na lista' : ''}`}
                    >
                      <Text style={styles.nome}>{f.product}</Text>
                      <Text style={styles.meta}>
                        {`${String(f.quantity).replace('.', ',')} ${f.unit} · ${f.aisle}`}
                        {naLista ? ' · já na lista' : ''}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.estrela}
                      onPress={() => onAlternarFavorito(f)}
                      accessibilityRole="button"
                      accessibilityLabel={f.favorito ? `Tirar ${f.product} dos favoritos` : `Marcar ${f.product} como favorito`}
                      accessibilityState={{ selected: f.favorito }}
                    >
                      <Text style={[styles.estrelaIcone, f.favorito && { color: Casa.accent }]}>{f.favorito ? '★' : '☆'}</Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
            <View style={{ height: Spacing.xl }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fechar: { width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' },
  vazio: { paddingVertical: Spacing.xxl, gap: Spacing.sm },
  vazioTitulo: { fontSize: 15, fontWeight: '700', color: Sheet.title },
  vazioTexto: { fontSize: 13, color: Sheet.muted, lineHeight: 19 },
  linha: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: Sheet.line, borderRadius: Radius.xs },
  nomeArea: { flex: 1, minHeight: TAP_TARGET + 8, justifyContent: 'center', paddingVertical: Spacing.sm },
  nome: { fontSize: 15, fontWeight: '600', color: Sheet.title },
  meta: { fontSize: 12, color: Sheet.muted },
  estrela: { width: TAP_TARGET, height: TAP_TARGET + 8, alignItems: 'center', justifyContent: 'center' },
  estrelaIcone: { fontSize: 24, color: Sheet.muted },
});
