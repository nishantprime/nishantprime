(() => {
  const overlays = {
    expertise: document.getElementById("overlay-expertise"),
    contact: document.getElementById("overlay-contact"),
  };

  let activeOverlay = null;
  let lastTrigger = null;

  function openOverlay(key, triggerEl) {
    const el = overlays[key];
    if (!el) return;

    if (activeOverlay && activeOverlay !== el) {
      closeOverlay(activeOverlay, true);
    }

    lastTrigger = triggerEl || document.activeElement;
    el.hidden = false;
    // Force reflow before adding .is-open so CSS transitions run smoothly
    void el.offsetWidth;
    el.classList.add("is-open");
    activeOverlay = el;
    document.body.style.overflow = "hidden";

    const closeBtn = el.querySelector(".overlay-close");
    if (closeBtn) {
      closeBtn.focus({ preventScroll: true });
    }
  }

  function closeOverlay(el, immediate = false) {
    if (!el) return;
    el.classList.remove("is-open");

    const finalize = () => {
      if (!el.classList.contains("is-open")) {
        el.hidden = true;
      }
    };

    if (immediate) {
      finalize();
    } else {
      window.setTimeout(finalize, 380);
    }

    if (activeOverlay === el) {
      activeOverlay = null;
      document.body.style.overflow = "";
      if (lastTrigger && typeof lastTrigger.focus === "function") {
        lastTrigger.focus({ preventScroll: true });
      }
    }
  }

  // Trigger buttons for Featured Works, Expertise, Say Hi!
  document.querySelectorAll("[data-overlay]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openOverlay(btn.dataset.overlay, btn);
    });
  });

  // Close triggers (backdrop & close button)
  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => {
      const parentOverlay = el.closest(".overlay");
      closeOverlay(parentOverlay);
    });
  });

  // Escape key closes active overlay
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && activeOverlay) {
      closeOverlay(activeOverlay);
    }
  });

  // Mood switcher controls
  const moodDots = Array.from(document.querySelectorAll(".mood-dot"));
  const autoBtn = document.getElementById("mood-auto-btn");

  function syncMoodUI(activeIdx) {
    moodDots.forEach((dot, idx) => {
      dot.classList.toggle("is-active", idx === activeIdx);
    });
    if (autoBtn && window.HeroMood) {
      autoBtn.classList.toggle("is-on", window.HeroMood.isAuto());
    }
  }

  window.updateMoodDots = (activeIdx) => {
    moodDots.forEach((dot, idx) => {
      dot.classList.toggle("is-active", idx === activeIdx);
    });
  };

  moodDots.forEach((dot) => {
    dot.addEventListener("click", () => {
      const idx = Number(dot.dataset.mood);
      if (window.HeroMood) {
        window.HeroMood.setMood(idx);
      }
      syncMoodUI(idx);
    });
  });

  if (autoBtn) {
    autoBtn.addEventListener("click", () => {
      if (!window.HeroMood) return;
      const nextAuto = !window.HeroMood.isAuto();
      window.HeroMood.setAuto(nextAuto);
      syncMoodUI(window.HeroMood.getActiveIndex());
    });
  }

  // 1-click Copy Email inside Say Hi! overlay
  const copyBtn = document.getElementById("copy-email-btn");
  if (copyBtn) {
    let copyTimer = null;
    copyBtn.addEventListener("click", async () => {
      const email = copyBtn.dataset.email || "nishantkumarprime@gmail.com";
      try {
        await navigator.clipboard.writeText(email);
        copyBtn.textContent = "Copied!";
        copyBtn.classList.add("is-copied");
        clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => {
          copyBtn.textContent = "Copy";
          copyBtn.classList.remove("is-copied");
        }, 1800);
      } catch {
        window.location.href = `mailto:${email}`;
      }
    });
  }
})();
