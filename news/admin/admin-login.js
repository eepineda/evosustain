(()=>{
  const SUPABASE_URL = "https://poywsdigujbarvnzbfnz.supabase.co";
  const SUPABASE_KEY = "sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
  const ADMIN_EMAIL = "eepinedacarrasco@gmail.com";

  document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("loginForm");
    const emailInput = document.getElementById("email");
    const codeInput = document.getElementById("otpCode");
    const message = document.getElementById("loginMessage");
    const submitButton = form?.querySelector('button[type="submit"]');
    const emailLabel = document.getElementById("emailStepLabel");
    const codeLabel = document.getElementById("otpStepLabel");
    if (!form || !emailInput || !codeInput || !message || !submitButton) return;

    let client = null;
    let awaitingCode = false;
    let requestedEmail = "";

    const setBusy = busy => {
      submitButton.disabled = busy;
      submitButton.textContent = busy
        ? (awaitingCode ? "Verificando código…" : "Enviando código…")
        : (awaitingCode ? "Verificar e iniciar sesión" : "Enviar código de acceso");
    };

    form.addEventListener("submit", async event => {
      event.preventDefault();
      message.textContent = "";

      if (!window.supabase?.createClient) {
        message.textContent = "No se ha podido cargar el servicio de acceso. Comprueba la conexión y recarga.";
        return;
      }

      if (!client) {
        client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
            flowType: "pkce"
          }
        });
      }

      setBusy(true);
      try {
        if (!awaitingCode) {
          const email = emailInput.value.trim().toLowerCase();
          if (email !== ADMIN_EMAIL) throw new Error("Correo no autorizado.");

          const { error } = await client.auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false }
          });
          if (error) throw error;

          requestedEmail = email;
          awaitingCode = true;
          emailInput.disabled = true;
          codeInput.disabled = false;
          codeInput.required = true;
          codeInput.hidden = false;
          if (emailLabel) emailLabel.hidden = true;
          if (codeLabel) codeLabel.hidden = false;
          codeInput.focus();
          message.textContent = "Código enviado. Revisa tu correo y escribe aquí los ocho dígitos.";
        } else {
          const token = codeInput.value.replace(/\D/g, "").slice(0, 8);
          if (!/^\d{8}$/.test(token)) throw new Error("Introduce el código de ocho dígitos.");

          const { error } = await client.auth.verifyOtp({
            email: requestedEmail,
            token,
            type: "email"
          });
          if (error) throw error;

          message.textContent = "Código verificado. Abriendo el espacio editorial…";
          window.location.replace("/news/admin/");
        }
      } catch (error) {
        console.error("Evoford News OTP login:", error);
        message.textContent = error?.message || "No se pudo completar el acceso.";
      } finally {
        setBusy(false);
      }
    });

    codeInput.addEventListener("input", () => {
      codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 8);
    });
  });
})();