(()=> {
  const SUPABASE_URL = "https://poywsdigujbarvnzbfnz.supabase.co";
  const SUPABASE_KEY = "sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
  const ADMIN_EMAIL = "eepinedacarrasco@gmail.com";
  document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("loginForm");
    const emailInput = document.getElementById("email");
    const message = document.getElementById("loginMessage");
    if (!form || !emailInput || !message) return;
    const button = form.querySelector('button[type="submit"]');
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const email = emailInput.value.trim().toLowerCase();
      message.textContent = "";
      if (email !== ADMIN_EMAIL) {
        message.textContent = "Correo no autorizado.";
        return;
      }
      if (!window.supabase?.createClient) {
        message.textContent = "No se ha podido cargar el servicio de acceso. Comprueba la conexión y recarga.";
        return;
      }
      if (button) button.disabled = true;
      message.textContent = "Enviando enlace seguro…";
      try {
        const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
        const { error } = await client.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: "https://evoford.com/news/admin/",
            shouldCreateUser: false
          }
        });
        if (error) throw error;
        message.textContent = "Solicitud enviada. Revisa tu bandeja de entrada y correo no deseado.";
      } catch (error) {
        console.error("Evoford News standalone login:", error);
        message.textContent = "No se pudo enviar el enlace: " + (error?.message || "error de conexión");
      } finally {
        if (button) button.disabled = false;
      }
    });
  });
})();