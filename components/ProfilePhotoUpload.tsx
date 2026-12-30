import { useState } from 'react';
import { Modal, View, Text, Image, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/services/firebase';
import { traduzirErroFoto, uploadToCloudinary } from '@/services/cloudinary';
import { otimizarFotoCloudinary } from '@/lib/fotoUrl';
import { Sheet } from '@/constants/design';
import type { PersonId } from '@/types/database';

interface ProfilePhotoUploadProps {
  visible: boolean;
  userId: PersonId;
  currentPhotoUrl?: string | null;
  fallbackImage: number;
  profileColor: string;
  /** Cor do texto do botão, legível sobre `profileColor` (AA). */
  profileTextColor?: string;
  onPhotoSelected: (url: string) => void;
  onClose: () => void;
}

export function ProfilePhotoUpload({
  visible,
  userId,
  currentPhotoUrl,
  fallbackImage,
  profileColor,
  profileTextColor = '#fff',
  onPhotoSelected,
  onClose,
}: ProfilePhotoUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [codigoErro, setCodigoErro] = useState('');
  const foto = otimizarFotoCloudinary(currentPhotoUrl);

  const pickAndUploadImage = async () => {
    if (uploading) return; // trava toque duplo
    setError('');
    setCodigoErro('');
    // O carregando só liga depois de escolher a foto: no Safari, cancelar o
    // seletor às vezes não avisa ninguém, e o botão giraria para sempre.
    try {
      // Pedir permissão e abrir a galeria também podem falhar (ex: navegador
      // que bloqueia o seletor). Antes ficava fora do try: erro solto e
      // nenhuma mensagem. Agora tudo passa pelo mesmo tratamento.
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError('Precisamos de acesso às suas fotos para continuar.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.[0]) return;

      setUploading(true);
      const url = await uploadToCloudinary(result.assets[0].uri);
      await updateDoc(doc(db, 'users', userId), {
        photoUrl: url,
        updatedAt: serverTimestamp(),
      });
      onPhotoSelected(url);
      onClose();
    } catch (err) {
      // Antes a mensagem técnica crua ia para a tela (nome de variável, etc.).
      const { mensagem, codigo } = traduzirErroFoto(err);
      setError(mensagem);
      setCodigoErro(codigo);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={styles.title}>Foto de perfil</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
            >
              <Text style={styles.close}>✕</Text>
            </TouchableOpacity>
          </View>

          <Image
            source={foto ? { uri: foto } : fallbackImage}
            style={styles.preview}
          />

          {error ? (
            <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          {codigoErro ? <Text style={styles.codigo}>código: {codigoErro}</Text> : null}

          <TouchableOpacity
            style={[styles.button, { backgroundColor: profileColor }]}
            onPress={pickAndUploadImage}
            disabled={uploading}
            accessibilityRole="button"
            accessibilityLabel="Escolher foto"
            accessibilityState={{ busy: uploading }}
          >
            {uploading ? (
              <ActivityIndicator color={profileTextColor} />
            ) : (
              <Text style={[styles.buttonText, { color: profileTextColor }]}>📸 Escolher foto</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  content: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: 16 },
  title: { fontSize: 18, fontWeight: '700', color: '#2a2a2a' },
  // #999 sobre branco dava 2.85:1.
  close: { fontSize: 22, color: Sheet.muted },
  closeBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  preview: { width: 120, height: 120, borderRadius: 60, marginBottom: 20 },
  error: { color: '#C62828', fontSize: 13, marginBottom: 4, textAlign: 'center' },
  codigo: { color: '#5F5F5F', fontSize: 11, marginBottom: 12, textAlign: 'center' },
  button: { paddingVertical: 14, paddingHorizontal: 32, borderRadius: 10, minWidth: 200, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
