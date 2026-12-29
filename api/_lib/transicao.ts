// Chave da migração (Fase 0).
//
// true  = enquanto existir app antigo em uso (APK antigo e o web antes do
//         passo 4): as rotas também gravam o sha256 em users/{id}.pinHash,
//         porque é por ali que o app antigo confere o PIN.
// false = passo 6 em diante: o hash vive SÓ em segredos_pin no servidor.
export const MANTER_PIN_LEGADO = true;
