import React, { useState, useMemo } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView,
  Modal, TextInput, FlatList, ActivityIndicator,
} from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSharedActivities, getActivitiesForPerson, isActivityOnDate, isCompletedOnDate } from '@/hooks/useSharedActivities';
import { useCalendarEvents, type CalendarEvent } from '@/hooks/useCalendarEvents';
import { useAcaoComTrava, executarComAviso } from '@/hooks/useAcaoComTrava';
import { useHidratado } from '@/hooks/useHidratado';
import { useSessao } from '@/context/SessaoContext';
import { AvisoErro } from '@/components/aviso-erro';
import { makeCalendarStyles } from '@/constants/calendarStyles';
import { CALENDAR_THEMES } from '@/constants/profileTheme';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { Sheet } from '@/constants/design';
import { showConfirm } from '@/utils/alert';
import type { PersonId } from '@/types/database';

/**
 * Calendário pessoal. Antes eram seis arquivos de 280 linhas iguais
 * (calendarioA, E, G, L, R, V); agora as rotas só dizem de quem é.
 */

const PREFIXO = '[CALENDARIO]';
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Aumenta a área de toque de botões pequenos até 44 px sem mexer no layout. */
const alvo = (lado: number) => {
  const folga = Math.max(0, Math.ceil((44 - lado) / 2));
  return { top: folga, bottom: folga, left: folga, right: folga };
};

export function TelaCalendario({ personId }: { personId: PersonId }) {
  const { perfilDaSessao, carregando: sessaoCarregando } = useSessao();
  // A data de hoje não existe no HTML do build (static rendering): até
  // hidratar, a tela mostra só o fundo, igual nos dois lados (#418).
  const hidratado = useHidratado();

  if (!hidratado || sessaoCarregando) {
    return <View style={{ flex: 1, backgroundColor: CALENDAR_THEMES[personId].page }} />;
  }
  // Cada um só abre o próprio calendário (antes qualquer perfil abria o de
  // outro digitando /calendario/calendarioX).
  if (perfilDaSessao !== personId) {
    return <Redirect href="/" />;
  }
  return <Calendario personId={personId} />;
}

function Calendario({ personId }: { personId: PersonId }) {
  const theme = CALENDAR_THEMES[personId];
  const nome = PERSON_PROFILES[personId].name;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeCalendarStyles(theme), [theme]);
  // Antes abria sempre em janeiro de 2026 (data fixa no código).
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [modalVisible, setModalVisible] = useState(false);
  const [monthPickerVisible, setMonthPickerVisible] = useState(false);
  const [yearPickerVisible, setYearPickerVisible] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formTime, setFormTime] = useState('');
  const { activities, toggleCompletion } = useSharedActivities();
  const myActivities = getActivitiesForPerson(activities, personId);
  const salvar = useAcaoComTrava(PREFIXO);

  // Os eventos vivem no Firestore. Antes ficavam só no AsyncStorage daquele
  // aparelho, e um efeito de salvar disparava com a lista vazia antes de o
  // carregamento terminar, o que apagava tudo de vez em quando.
  const { events, loading, error, addEvent, updateEvent, deleteEvent } = useCalendarEvents(personId);

  const getDaysInMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const getFirstDayOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  const formatDate = (day: number, month: number, year: number) => `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`;
  const handlePreviousMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1));
  const handleNextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1));
  const handleSelectMonth = (monthIndex: number) => { setCurrentDate(new Date(currentDate.getFullYear(), monthIndex)); setMonthPickerVisible(false); };
  const handleSelectYear = (year: number) => { setCurrentDate(new Date(year, currentDate.getMonth())); setYearPickerVisible(false); };

  const handleDayPress = (day: number) => {
    const dateStr = formatDate(day, currentDate.getMonth(), currentDate.getFullYear());
    setSelectedDate(dateStr); setEditingEventId(null); setFormTitle(''); setFormDescription(''); setFormTime(''); setModalVisible(true);
  };

  const handleAddEvent = async () => {
    const title = formTitle.trim();
    if (!title) { setModalVisible(false); return; }
    // Antes sem try/catch: se falhasse, o modal fechava como se tivesse salvo.
    const ok = await salvar.executar(editingEventId ? 'editar-evento' : 'criar-evento', () =>
      editingEventId
        ? updateEvent(editingEventId, { title, description: formDescription, time: formTime })
        : addEvent({ date: selectedDate, title, description: formDescription, time: formTime })
    );
    if (!ok) return;
    setModalVisible(false); setEditingEventId(null); setFormTitle(''); setFormDescription(''); setFormTime('');
  };

  const handleDeleteEvent = (event: CalendarEvent) => {
    showConfirm(
      {
        title: 'Excluir evento',
        message: `Excluir "${event.title}" de ${event.date}? Isso não tem como desfazer.`,
        confirmText: 'Excluir',
        destructive: true,
      },
      () => { executarComAviso(PREFIXO, 'excluir-evento', () => deleteEvent(event.id)); }
    );
  };

  const openEditModal = (event: CalendarEvent) => {
    setSelectedDate(event.date ?? ''); setEditingEventId(event.id); setFormTitle(event.title ?? '');
    setFormDescription(event.description ?? ''); setFormTime(event.time ?? ''); setModalVisible(true);
  };
  const getEventsForDate = (date: string) => events.filter(e => e.date === date);
  const parseDateStr = (dateStr: string) => { const [d, m, y] = dateStr.split('/').map(Number); return new Date(y, m - 1, d); };
  const getActivitiesForDate = (dateStr: string) => (dateStr ? myActivities.filter(a => isActivityOnDate(a, parseDateStr(dateStr))) : []);
  // Evento sem data (documento antigo ou editado à mão) não pode quebrar a lista.
  const getEventsForMonth = () => events
    .filter(e => { const [, month, year] = (e.date ?? '').split('/'); return parseInt(month) === currentDate.getMonth() + 1 && parseInt(year) === currentDate.getFullYear(); })
    .sort((a, b) => parseInt(a.date.split('/')[0]) - parseInt(b.date.split('/')[0]));

  const daysInMonth = getDaysInMonth(currentDate);
  const firstDay = getFirstDayOfMonth(currentDate);
  const calendarDays: (number | null)[] = [...Array(firstDay).fill(null), ...Array(daysInMonth).fill(null).map((_, i) => i + 1)];
  const monthEvents = getEventsForMonth();
  // Dez anos para trás e para frente de hoje (antes era fixo 2016 a 2035).
  const anoAtual = new Date().getFullYear();
  const years = Array.from({ length: 21 }, (_, i) => anoAtual - 10 + i);
  const hoje = new Date();
  const saveDisabled = !formTitle.trim() || salvar.ocupado;
  const atividadesDoDia = getActivitiesForDate(selectedDate);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} activeOpacity={0.7} hitSlop={alvo(40)} accessibilityRole="button" accessibilityLabel="Voltar">
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">Calendário {nome}</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false}>
        <AvisoErro erro={error} titulo="Não foi possível carregar os eventos" corTexto={theme.ink} corFundo={theme.surface} />
        <View style={styles.monthSelector}>
          <TouchableOpacity style={styles.monthArrow} onPress={handlePreviousMonth} activeOpacity={0.7} hitSlop={alvo(36)} accessibilityRole="button" accessibilityLabel="Mês anterior"><Text style={styles.arrowText}>←</Text></TouchableOpacity>
          <View style={styles.monthYearGroup}>
            <TouchableOpacity style={styles.monthYearContainer} onPress={() => setMonthPickerVisible(true)} activeOpacity={0.7} hitSlop={alvo(30)} accessibilityRole="button" accessibilityLabel={`Escolher mês, atual ${MESES[currentDate.getMonth()]}`}><Text style={styles.monthYearText}>{MESES[currentDate.getMonth()]}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.monthYearContainer} onPress={() => setYearPickerVisible(true)} activeOpacity={0.7} hitSlop={alvo(30)} accessibilityRole="button" accessibilityLabel={`Escolher ano, atual ${currentDate.getFullYear()}`}><Text style={styles.monthYearText}>{currentDate.getFullYear()}</Text></TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.monthArrow} onPress={handleNextMonth} activeOpacity={0.7} hitSlop={alvo(36)} accessibilityRole="button" accessibilityLabel="Próximo mês"><Text style={styles.arrowText}>→</Text></TouchableOpacity>
        </View>

        <View style={styles.weekDaysContainer}>
          {DIAS.map(day => (<View key={day} style={styles.weekDayCell}><Text style={styles.weekDayText}>{day}</Text></View>))}
        </View>

        <View style={styles.calendarGrid}>
          {calendarDays.map((day, index) => {
            const dateStr = day === null ? '' : formatDate(day, currentDate.getMonth(), currentDate.getFullYear());
            const dayEvents = dateStr ? getEventsForDate(dateStr) : [];
            const dayActivities = dateStr ? getActivitiesForDate(dateStr) : [];
            const hasEvents = dayEvents.length > 0;
            const hasActivities = dayActivities.length > 0;
            const isToday = day === hoje.getDate() && currentDate.getMonth() === hoje.getMonth() && currentDate.getFullYear() === hoje.getFullYear();
            return (
              <TouchableOpacity
                key={index}
                style={styles.dayCell}
                onPress={() => day !== null && handleDayPress(day)}
                disabled={day === null}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={day === null ? undefined : `Dia ${day}${isToday ? ', hoje' : ''}${hasEvents ? `, ${dayEvents.length} ${dayEvents.length === 1 ? 'evento' : 'eventos'}` : ''}`}
              >
                {day !== null && (
                  <View style={[styles.dayBox, isToday && styles.dayBoxToday, hasEvents && !isToday && styles.dayBoxEvent]}>
                    <Text style={[styles.dayNumber, hasEvents && styles.dayNumberEvent, isToday && styles.dayNumberToday]}>{day}</Text>
                    <View style={styles.dayMarkers}>
                      {hasEvents && dayEvents.slice(0, 2).map((_, idx) => (
                        <View key={idx} style={[styles.eventDot, isToday && styles.eventDotToday]} />
                      ))}
                      {dayEvents.length > 2 && <Text style={[styles.moreIndicator, isToday && styles.moreIndicatorToday]}>+</Text>}
                      {hasActivities && <View style={[styles.activityDot, isToday && styles.activityDotToday]} />}
                    </View>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={styles.eventDot} />
            <Text style={styles.legendText}>Evento</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={styles.activityDot} />
            <Text style={styles.legendText}>Atividade da casa</Text>
          </View>
        </View>

        <View style={styles.monthEventsSection}>
          <Text style={styles.sectionTitle} accessibilityRole="header">Eventos do mês</Text>
          {loading ? (
            <View style={styles.emptyEventsCard}>
              <ActivityIndicator color={theme.accent} accessibilityLabel="Carregando eventos" />
            </View>
          ) : monthEvents.length === 0 ? (
            <View style={styles.emptyEventsCard}>
              <Text style={styles.emptyEventsText}>Nenhum evento este mês.{'\n'}Toque em um dia para criar o primeiro.</Text>
            </View>
          ) : (
            monthEvents.map(event => (
              <View key={event.id} style={styles.eventCard}>
                <View style={styles.eventCardContent}>
                  <View style={styles.eventDateBadge}><Text style={styles.eventDateText}>{event.date.split('/')[0]}</Text></View>
                  <View style={styles.eventInfo}>
                    <Text style={styles.eventTitle}>{event.title}</Text>
                    {event.time ? <Text style={styles.eventTime}>{event.time}</Text> : null}
                    {event.description ? <Text style={styles.eventDescription}>{event.description}</Text> : null}
                  </View>
                </View>
                <View style={styles.eventActions}>
                  <TouchableOpacity onPress={() => openEditModal(event)} style={styles.eventActionBtn} activeOpacity={0.6} hitSlop={alvo(34)} accessibilityRole="button" accessibilityLabel={`Editar ${event.title}`}><Text style={styles.eventActionIcon}>✏️</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDeleteEvent(event)} style={styles.eventActionBtn} activeOpacity={0.6} hitSlop={alvo(34)} accessibilityRole="button" accessibilityLabel={`Excluir ${event.title}`}><Text style={styles.eventActionIcon}>🗑️</Text></TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalGrabber} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingEventId ? 'Editar evento' : 'Novo evento'}</Text>
              <TouchableOpacity style={styles.closeModal} onPress={() => setModalVisible(false)} activeOpacity={0.6} hitSlop={alvo(32)} accessibilityRole="button" accessibilityLabel="Fechar"><Text style={styles.closeModalIcon}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <View style={styles.dateDisplay}>
                <Text style={styles.dateDisplayLabel}>Data</Text>
                <Text style={styles.dateDisplayValue}>{selectedDate}</Text>
              </View>
              {atividadesDoDia.length > 0 && (
                <View style={styles.activitiesSection}>
                  <Text style={styles.activitiesSectionTitle}>ATIVIDADES DA CASA</Text>
                  {atividadesDoDia.map(activity => {
                    const completed = isCompletedOnDate(activity, selectedDate);
                    return (
                      <TouchableOpacity
                        key={activity.id}
                        style={styles.activityRow}
                        onPress={() => executarComAviso(PREFIXO, 'marcar-atividade', () => toggleCompletion(activity, selectedDate, personId, nome))}
                        activeOpacity={0.7}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: completed }}
                        accessibilityLabel={activity.title || 'Atividade da casa sem título'}
                      >
                        <View style={[styles.activityCheckbox, completed && styles.activityCheckboxDone]}>
                          {completed && <Text style={styles.activityCheckmark}>✓</Text>}
                        </View>
                        <Text style={[styles.activityText, completed && styles.activityTextCompleted]}>{activity.title || 'Sem título'}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Título do evento *</Text>
                <TextInput style={styles.input} placeholder="Ex: Reunião, aniversário..." value={formTitle} onChangeText={setFormTitle} placeholderTextColor={Sheet.placeholder} accessibilityLabel="Título do evento" maxLength={200} />
                {!formTitle.trim() && <Text style={styles.fieldHint}>O título é obrigatório para salvar.</Text>}
              </View>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Horário (opcional)</Text>
                <TextInput style={styles.input} placeholder="Ex: 14:00" value={formTime} onChangeText={setFormTime} placeholderTextColor={Sheet.placeholder} accessibilityLabel="Horário do evento" maxLength={20} />
              </View>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Descrição (opcional)</Text>
                <TextInput style={[styles.input, styles.textArea]} placeholder="Detalhes..." value={formDescription} onChangeText={setFormDescription} placeholderTextColor={Sheet.placeholder} multiline numberOfLines={3} accessibilityLabel="Descrição do evento" maxLength={2000} />
              </View>
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)} activeOpacity={0.7} accessibilityRole="button"><Text style={styles.cancelBtnText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, saveDisabled && styles.confirmBtnDisabled]}
                onPress={handleAddEvent}
                disabled={saveDisabled}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Salvar evento"
                accessibilityState={{ disabled: saveDisabled, busy: salvar.ocupado }}
              >
                {salvar.ocupado ? <ActivityIndicator color={theme.onAccent} /> : <Text style={styles.confirmBtnText}>Salvar</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={monthPickerVisible} transparent animationType="fade" onRequestClose={() => setMonthPickerVisible(false)}>
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerContent}>
            <Text style={styles.pickerTitle}>Selecione o mês</Text>
            <FlatList data={MESES} keyExtractor={(_, i) => i.toString()} numColumns={3} scrollEnabled={false} columnWrapperStyle={styles.pickerRow}
              renderItem={({ item, index }) => (
                <TouchableOpacity style={[styles.pickerBtn, currentDate.getMonth() === index && styles.pickerBtnActive]} onPress={() => handleSelectMonth(index)} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={item} accessibilityState={{ selected: currentDate.getMonth() === index }}>
                  <Text style={[styles.pickerBtnText, currentDate.getMonth() === index && styles.pickerBtnTextActive]}>{item.substring(0, 3)}</Text>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.pickerCloseBtn} onPress={() => setMonthPickerVisible(false)} activeOpacity={0.7} accessibilityRole="button"><Text style={styles.pickerCloseBtnText}>Fechar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={yearPickerVisible} transparent animationType="fade" onRequestClose={() => setYearPickerVisible(false)}>
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerContent}>
            <Text style={styles.pickerTitle}>Selecione o ano</Text>
            <FlatList data={years} keyExtractor={(item) => item.toString()} numColumns={3} columnWrapperStyle={styles.pickerRow}
              renderItem={({ item }) => (
                <TouchableOpacity style={[styles.pickerBtn, currentDate.getFullYear() === item && styles.pickerBtnActive]} onPress={() => handleSelectYear(item)} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={String(item)} accessibilityState={{ selected: currentDate.getFullYear() === item }}>
                  <Text style={[styles.pickerBtnText, currentDate.getFullYear() === item && styles.pickerBtnTextActive]}>{item}</Text>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.pickerCloseBtn} onPress={() => setYearPickerVisible(false)} activeOpacity={0.7} accessibilityRole="button"><Text style={styles.pickerCloseBtnText}>Fechar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}
