# Integração das Avaliações Online

1. Crie um projeto no Supabase.
2. Abra o SQL Editor e execute o conteúdo de supabase-setup.sql.
3. Em Project Settings > API, copie a Project URL e a anon public key.
4. Preencha backend-config.js com esses valores.
5. Mantenha o bucket review-media como público para exibir fotos e vídeos enviados.

Exemplo de configuração em backend-config.js:

window.AUTOBEN_SUPABASE_CONFIG = {
    url: 'https://SEU-PROJETO.supabase.co',
    anonKey: 'SUA_ANON_KEY',
    bucket: 'review-media',
    table: 'reviews'
};

Depois disso, as avaliações enviadas pelo formulário serão salvas online e carregadas para todos os visitantes do site.