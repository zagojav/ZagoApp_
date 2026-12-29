import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Image,
  ActivityIndicator,
  type ImageSourcePropType,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSharedActivities, getActivitiesForPerson, relevantDateKeyForToday, isCompletedOnDate } from '@/hooks/useSharedActivities';
import { useReminders } from '@/hooks/useReminders';
import { usePersonalTasks, type PersonalTask } from '@/hooks/usePersonalTasks';
import { useAcaoComTrava, executarComAviso } from '@/hooks/useAcaoComTrava';
import { OverdueTasksBanner } from '@/components/OverdueTasksBanner';
import { BlocoHoje } from '@/components/hoje/BlocoHoje';
import { AvisoErro } from '@/components/aviso-erro';
import { makeProfileStyles } from '@/constants/profileStyles';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { PERSON_PROFILES } from '@/constants/personProfiles';
import { Sheet } from '@/constants/design';
import { showConfirm } from '@/utils/alert';
import type { PersonId, Reminder } from '@/types/database';

/**
 * Tela pessoal (Home de cada perfil).
 *
 * Antes eram seis arquivos de 606 linhas, idênticos a não ser pelo nome, pela
 * paleta, pela rota do calendário e pela ilustração do rodapé. Toda correção
 * precisava ser repetida seis vezes (e às vezes não era). Agora é uma tela só,
 * com o que muda por pessoa nestas duas tabelas.
 */
const CALENDARIO: Record<PersonId, Href> = {
  guilherme: '/calendario/calendarioG',
  amanda: '/calendario/calendarioA',
  renata: '/calendario/calendarioR',
  vander: '/calendario/calendarioV',
  emanuella: '/calendario/calendarioE',
  lucas: '/calendario/calendarioL',
};

const RODAPE: Record<PersonId, ImageSourcePropType> = {
  guilherme: require('@/assets/images/pensa.png'),
  amanda: require('@/assets/images/hooty.png'),
  renata: require('@/assets/images/stit.png'),
  vander: require('@/assets/images/reidanoite.png'),
  emanuella: require('@/assets/images/mariecat.png'),
  lucas: require('@/assets/images/formula1.png'),
};

/** Aumenta a área de toque dos botões pequenos até 44 px sem mexer no layout. */
const alvo = (lado: number) => {
  const folga = Math.max(0, Math.ceil((44 - lado) / 2));
  return { top: folga, bottom: folga, left: folga, right: folga };
};

const PREFIXO = '[PESSOAL]';

export function TelaPessoal({ personId }: { personId: PersonId }) {
  const theme = PROFILE_THEMES[personId];
  const nome = PERSON_PROFILES[personId].name;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeProfileStyles(theme), [theme]);
  const [taskModalVisible, setTaskModalVisible] = useState(false);
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [formTaskTitle, setFormTaskTitle] = useState('');
  const [formNoteSubject, setFormNoteSubject] = useState('');
  const [formNoteDate, setFormNoteDate] = useState('');
  const [showCompletedNotes, setShowCompletedNotes] = useState(false);
  const { activities, error: activitiesError, toggleCompletion } = useSharedActivities();
  const myActivities = getActivitiesForPerson(activities, personId);
  const { tasks, loading: tasksLoading, error: tasksError, addTask, renameTask, toggleTask, deleteTask } = usePersonalTasks(personId);
  const {
    reminders,
    completed: completedReminders,
    loading: remindersLoading,
    error: remindersError,
    addReminder,
    updateReminder,
    completeReminder,
    uncompleteReminder,
    deleteReminder,
  } = useReminders(personId);
  // Trava separada para cada modal: salvar uma tarefa não bloqueia o lembrete.
  const salvarTarefa = useAcaoComTrava(PREFIXO);
  const salvarLembrete = useAcaoComTrava(PREFIXO);

  const completedTasks = tasks.filter(t => t.completed).length;
  const totalTasks = tasks.length;
  const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

  // === TAREFAS PESSOAIS ===
  const handleAddTask = async () => {
    const title = formTaskTitle.trim();
    if (!title) {
      setTaskModalVisible(false);
      return;
    }

    // Antes: sem try/catch. Se a gravação falhasse, o modal fechava como se
    // tivesse salvo e a tarefa simplesmente não aparecia.
    const ok = await salvarTarefa.executar(editingTaskId ? 'renomear-tarefa' : 'criar-tarefa', () =>
      editingTaskId ? renameTask(editingTaskId, title) : addTask(title)
    );
    if (!ok) return;

    setTaskModalVisible(false);
    setEditingTaskId(null);
    setFormTaskTitle('');
  };

  const handleDeleteTask = (task: PersonalTask) => {
    showConfirm(
      {
        title: 'Excluir tarefa',
        message: `Excluir "${task.title}"? Isso não tem como desfazer.`,
        confirmText: 'Excluir',
        destructive: true,
      },
      () => { executarComAviso(PREFIXO, 'excluir-tarefa', () => deleteTask(task.id)); }
    );
  };

  const openTaskEditModal = (task: PersonalTask) => {
    setEditingTaskId(task.id);
    setFormTaskTitle(task.title);
    setTaskModalVisible(true);
  };

  const openTaskNewModal = () => {
    setEditingTaskId(null);
    setFormTaskTitle('');
    setTaskModalVisible(true);
  };

  // === LEMBRETES ===
  const handleAddNote = async () => {
    if (!formNoteSubject.trim() && !formNoteDate.trim()) {
      setNoteModalVisible(false);
      return;
    }

    const ok = await salvarLembrete.executar(editingNoteId ? 'editar-lembrete' : 'criar-lembrete', () =>
      editingNoteId
        ? updateReminder(editingNoteId, formNoteSubject, formNoteDate)
        : addReminder(formNoteSubject, formNoteDate)
    );
    if (!ok) return;

    setNoteModalVisible(false);
    setEditingNoteId(null);
    setFormNoteSubject('');
    setFormNoteDate('');
  };

  const handleDeleteNote = (reminder: Reminder) => {
    showConfirm(
      {
        title: 'Excluir lembrete',
        message: `Excluir "${reminder.subject}"? Isso não tem como desfazer.`,
        confirmText: 'Excluir',
        destructive: true,
      },
      () => { executarComAviso(PREFIXO, 'excluir-lembrete', () => deleteReminder(reminder.id)); }
    );
  };

  const openNoteEditModal = (reminder: Reminder) => {
    setEditingNoteId(reminder.id);
    setFormNoteSubject(reminder.subject ?? '');
    setFormNoteDate(reminder.date ?? '');
    setNoteModalVisible(true);
  };

  const openNoteNewModal = () => {
    setEditingNoteId(null);
    setFormNoteSubject('');
    setFormNoteDate('');
    setNoteModalVisible(true);
  };

  const getMotivationalMessage = () => {
    if (totalTasks === 0) {
      return '✨ Sem tarefas por enquanto, aproveite o momento!';
    }
    if (completionPercentage === 100) {
      return '🎉 Parabéns! Você completou todas as tarefas de hoje!';
    }
    if (completionPercentage >= 75) {
      return '🚀 Você está quase lá, continue assim!';
    }
    if (completionPercentage >= 50) {
      return '💪 Metade do caminho percorrido, vamos lá!';
    }
    return '🌱 Vamos começar a conquista!';
  };

  const taskSaveDisabled = !formTaskTitle.trim() || salvarTarefa.ocupado;
  const noteSaveDisabled = (!formNoteSubject.trim() && !formNoteDate.trim()) || salvarLembrete.ocupado;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerName} numberOfLines={1} accessibilityRole="header">{nome}</Text>
        <Text style={styles.headerSubtitle}>👋 Olá, {nome}!</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false}>
        <BlocoHoje
          personId={personId}
          lembretes={reminders}
          carregandoLembretes={remindersLoading}
          aoAbrirLembrete={(id) => {
            const r = reminders.find((x) => x.id === id);
            if (r) openNoteEditModal(r);
          }}
        />
        <OverdueTasksBanner personId={personId} />
        <AvisoErro
          erro={tasksError ?? activitiesError}
          titulo="Não foi possível carregar as tarefas"
          corTexto={styles.taskText.color as string}
          corFundo={theme.card}
        />
        <AvisoErro
          erro={remindersError}
          titulo="Não foi possível carregar os lembretes"
          corTexto={styles.taskText.color as string}
          corFundo={theme.card}
        />
        {/* Card Estatísticas */}
        <View style={styles.statsCard}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{completedTasks}</Text>
            <Text style={styles.statLabel}>Concluídas</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{totalTasks - completedTasks}</Text>
            <Text style={styles.statLabel}>Pendentes</Text>
          </View>
        </View>

        {/* Barra de Progresso */}
        {totalTasks > 0 && (
          <View style={styles.progressContainer}>
            <View style={styles.progressHeader}>
              <Text style={styles.progressLabel}>Progresso do dia</Text>
              <Text style={styles.progressText}>
                {Math.round(completionPercentage)}% completo
              </Text>
            </View>
            <View style={styles.progressBar}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${completionPercentage}%` },
                ]}
              />
            </View>
          </View>
        )}

        {/* Mensagem Motivacional */}
        <View style={styles.motivationalCard}>
          <Text style={styles.motivationalText}>{getMotivationalMessage()}</Text>
        </View>

        {/* Seção Tarefas Pessoais */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">Minhas tarefas</Text>
            <TouchableOpacity
              style={styles.addSmallBtn}
              onPress={openTaskNewModal}
              activeOpacity={0.8}
              hitSlop={alvo(32)}
              accessibilityRole="button"
              accessibilityLabel="Adicionar tarefa"
            >
              <Text style={styles.addSmallIcon}>+</Text>
            </TouchableOpacity>
          </View>

          {tasksLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={theme.onCardAccent} accessibilityLabel="Carregando tarefas" />
            </View>
          ) : tasks.length === 0 && myActivities.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>Nenhuma tarefa ainda.{'\n'}Toque no + para adicionar a primeira.</Text>
            </View>
          ) : (
            <>
              {myActivities.map(activity => {
                const dateKey = relevantDateKeyForToday(activity);
                const done = isCompletedOnDate(activity, dateKey);
                return (
                  <TouchableOpacity
                    key={activity.id}
                    style={[styles.taskItem, done && styles.taskItemCompleted]}
                    onPress={() => executarComAviso(PREFIXO, 'marcar-atividade', () => toggleCompletion(activity, dateKey, personId, nome))}
                    activeOpacity={0.7}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done }}
                    accessibilityLabel={activity.title || 'Atividade da casa sem título'}
                  >
                    <View style={[styles.taskCheckbox, done && styles.taskCheckboxDone]}>
                      {done && <Text style={styles.taskCheckmark}>✓</Text>}
                    </View>
                    <View style={styles.taskBody}>
                      <Text style={[styles.taskText, done && styles.taskTextCompleted]}>
                        {activity.title || 'Sem título'}
                      </Text>
                      <Text style={styles.orgTaskBadge}>🏠 ATIVIDADE DA CASA</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
              {tasks.map(task => (
                <TouchableOpacity
                  key={task.id}
                  style={[styles.taskItem, task.completed && styles.taskItemCompleted]}
                  onPress={() => executarComAviso(PREFIXO, 'marcar-tarefa', () => toggleTask(task))}
                  activeOpacity={0.7}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !!task.completed }}
                  accessibilityLabel={task.title}
                >
                  <View style={[styles.taskCheckbox, task.completed && styles.taskCheckboxDone]}>
                    {task.completed && <Text style={styles.taskCheckmark}>✓</Text>}
                  </View>
                  <View style={styles.taskBody}>
                    <Text
                      style={[
                        styles.taskText,
                        task.completed && styles.taskTextCompleted,
                      ]}
                    >
                      {task.title}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => openTaskEditModal(task)}
                    style={styles.taskActionBtn}
                    activeOpacity={0.6}
                    hitSlop={alvo(32)}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar ${task.title}`}
                  >
                    <Text style={styles.taskActionIcon}>✏️</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDeleteTask(task)}
                    style={styles.taskActionBtn}
                    activeOpacity={0.6}
                    hitSlop={alvo(32)}
                    accessibilityRole="button"
                    accessibilityLabel={`Excluir ${task.title}`}
                  >
                    <Text style={styles.taskActionIcon}>🗑️</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </>
          )}
        </View>

        {/* Seção Lembretes */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">Lembretes</Text>
            <TouchableOpacity
              style={styles.addSmallBtn}
              onPress={openNoteNewModal}
              activeOpacity={0.8}
              hitSlop={alvo(32)}
              accessibilityRole="button"
              accessibilityLabel="Adicionar lembrete"
            >
              <Text style={styles.addSmallIcon}>+</Text>
            </TouchableOpacity>
          </View>

          {remindersLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={theme.onCardAccent} accessibilityLabel="Carregando lembretes" />
            </View>
          ) : reminders.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>Nenhum lembrete em aberto.{'\n'}Toque no + para adicionar.</Text>
            </View>
          ) : (
            <View style={styles.notesTable}>
              <View style={styles.tableHeader}>
                <View style={styles.colCheck} />
                <Text style={[styles.tableHeaderText, styles.colSubject]}>Assunto</Text>
                <Text style={[styles.tableHeaderText, styles.colDate]}>Data</Text>
                <View style={styles.colActions} />
              </View>
              {reminders.map(reminder => (
                <TouchableOpacity
                  key={reminder.id}
                  style={styles.tableRow}
                  onPress={() => openNoteEditModal(reminder)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar lembrete ${reminder.subject}`}
                >
                  <TouchableOpacity
                    onPress={() => executarComAviso(PREFIXO, 'concluir-lembrete', () => completeReminder(reminder.id))}
                    style={styles.reminderCheckbox}
                    activeOpacity={0.6}
                    hitSlop={alvo(22)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: false }}
                    accessibilityLabel={`Concluir ${reminder.subject}`}
                  />
                  <Text style={[styles.cellText, styles.colSubject]} numberOfLines={2}>
                    {reminder.subject}
                  </Text>
                  <Text style={[styles.cellDate, styles.colDate]}>
                    {reminder.date}
                  </Text>
                  <TouchableOpacity
                    onPress={() => handleDeleteNote(reminder)}
                    style={styles.deleteNoteBtn}
                    activeOpacity={0.6}
                    hitSlop={alvo(30)}
                    accessibilityRole="button"
                    accessibilityLabel={`Excluir ${reminder.subject}`}
                  >
                    <Text style={styles.deleteNoteIcon}>🗑️</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Concluídos: ficam acessíveis para reabrir. Marcar um lembrete
              como feito costumava fazê-lo sumir sem deixar rastro. */}
          {completedReminders.length > 0 && (
            <>
              <TouchableOpacity
                style={styles.completedToggle}
                onPress={() => setShowCompletedNotes(v => !v)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityState={{ expanded: showCompletedNotes }}
                accessibilityLabel={showCompletedNotes ? 'Esconder concluídos' : 'Mostrar concluídos'}
              >
                <Text style={styles.completedToggleText}>
                  {showCompletedNotes ? '▾' : '▸'}  Concluídos ({completedReminders.length})
                </Text>
              </TouchableOpacity>

              {showCompletedNotes && (
                <View style={styles.notesTable}>
                  {completedReminders.map(reminder => (
                    <View key={reminder.id} style={styles.tableRow}>
                      <TouchableOpacity
                        onPress={() => executarComAviso(PREFIXO, 'reabrir-lembrete', () => uncompleteReminder(reminder.id))}
                        style={[styles.reminderCheckbox, styles.reminderCheckboxDone]}
                        activeOpacity={0.6}
                        hitSlop={alvo(22)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: true }}
                        accessibilityLabel={`Reabrir ${reminder.subject}`}
                      >
                        <Text style={styles.reminderCheckIcon}>✓</Text>
                      </TouchableOpacity>
                      <Text style={[styles.cellText, styles.colSubject, styles.cellTextDone]} numberOfLines={2}>
                        {reminder.subject}
                      </Text>
                      <Text style={[styles.cellDate, styles.colDate]}>
                        {reminder.date}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleDeleteNote(reminder)}
                        style={styles.deleteNoteBtn}
                        activeOpacity={0.6}
                        hitSlop={alvo(30)}
                        accessibilityRole="button"
                        accessibilityLabel={`Excluir ${reminder.subject}`}
                      >
                        <Text style={styles.deleteNoteIcon}>🗑️</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
        </View>

        {/* Links para Outras Abas */}
        <View style={styles.quickLinksSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">Acesso rápido</Text>
          </View>
          <View style={styles.linksContainer}>
            {/* Mesmos nomes do menu lateral: antes aqui era "Afazeres da Casa"
                e no menu "Afazeres". */}
            <TouchableOpacity
              style={styles.quickLink}
              onPress={() => router.push('/afazeres')}
              activeOpacity={0.75}
              accessibilityRole="link"
              accessibilityLabel="Abrir Afazeres"
            >
              <Text style={styles.quickLinkText}>Afazeres</Text>
              <Text style={styles.quickLinkChevron}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickLink}
              onPress={() => router.push('/listas')}
              activeOpacity={0.75}
              accessibilityRole="link"
              accessibilityLabel="Abrir Listas"
            >
              <Text style={styles.quickLinkText}>Listas</Text>
              <Text style={styles.quickLinkChevron}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickLink}
              onPress={() => router.push(CALENDARIO[personId])}
              activeOpacity={0.75}
              accessibilityRole="link"
              accessibilityLabel="Abrir meu calendário"
            >
              <Text style={styles.quickLinkText}>Meu calendário</Text>
              <Text style={styles.quickLinkChevron}>›</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Ilustração do rodapé */}
        <View style={styles.footerContainer}>
          <Image
            source={RODAPE[personId]}
            style={styles.footerImage}
            resizeMode="contain"
            accessibilityRole="image"
            accessibilityLabel="Ilustração do perfil"
          />
        </View>
      </ScrollView>

      {/* Modal Tarefa */}
      <Modal
        visible={taskModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTaskModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalGrabber} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingTaskId ? 'Editar tarefa' : 'Nova tarefa'}
              </Text>
              <TouchableOpacity style={styles.closeModal} onPress={() => setTaskModalVisible(false)} activeOpacity={0.6} hitSlop={alvo(32)} accessibilityRole="button" accessibilityLabel="Fechar">
                <Text style={styles.closeModalIcon}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Descrição da tarefa</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: estudar, ler, exercitar..."
                  value={formTaskTitle}
                  onChangeText={setFormTaskTitle}
                  placeholderTextColor={Sheet.placeholder}
                  accessibilityLabel="Descrição da tarefa"
                  maxLength={300}
                />
                {!formTaskTitle.trim() && (
                  <Text style={styles.fieldHint}>Escreva algo para poder salvar.</Text>
                )}
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setTaskModalVisible(false)}
                activeOpacity={0.7}
                accessibilityRole="button"
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, taskSaveDisabled && styles.confirmBtnDisabled]}
                onPress={handleAddTask}
                disabled={taskSaveDisabled}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Salvar tarefa"
                accessibilityState={{ disabled: taskSaveDisabled, busy: salvarTarefa.ocupado }}
              >
                {salvarTarefa.ocupado ? (
                  <ActivityIndicator color={styles.confirmBtnText.color as string} />
                ) : (
                  <Text style={styles.confirmBtnText}>Salvar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Lembrete */}
      <Modal
        visible={noteModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNoteModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalGrabber} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingNoteId ? 'Editar lembrete' : 'Novo lembrete'}
              </Text>
              <TouchableOpacity style={styles.closeModal} onPress={() => setNoteModalVisible(false)} activeOpacity={0.6} hitSlop={alvo(32)} accessibilityRole="button" accessibilityLabel="Fechar">
                <Text style={styles.closeModalIcon}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Assunto</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: médico, prova, pagamento..."
                  value={formNoteSubject}
                  onChangeText={setFormNoteSubject}
                  placeholderTextColor={Sheet.placeholder}
                  accessibilityLabel="Assunto do lembrete"
                  maxLength={300}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Data</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: 05/02/2026"
                  value={formNoteDate}
                  onChangeText={setFormNoteDate}
                  placeholderTextColor={Sheet.placeholder}
                  accessibilityLabel="Data do lembrete"
                  maxLength={40}
                />
              </View>

              {!formNoteSubject.trim() && !formNoteDate.trim() && (
                <Text style={styles.fieldHint}>Preencha ao menos o assunto ou a data.</Text>
              )}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setNoteModalVisible(false)}
                activeOpacity={0.7}
                accessibilityRole="button"
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, noteSaveDisabled && styles.confirmBtnDisabled]}
                onPress={handleAddNote}
                disabled={noteSaveDisabled}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Salvar lembrete"
                accessibilityState={{ disabled: noteSaveDisabled, busy: salvarLembrete.ocupado }}
              >
                {salvarLembrete.ocupado ? (
                  <ActivityIndicator color={styles.confirmBtnText.color as string} />
                ) : (
                  <Text style={styles.confirmBtnText}>Salvar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}
