(function () {
  const actions = {
    ArrowLeft: 'button[data-action="session-prev"], button[onclick="goToPreviousQuestion()"]',
    ArrowRight: 'button[data-action="session-next"], button[onclick="goToNextQuestion()"]',
    Enter: 'button[data-action="submit-answer"], button[onclick="gradeAll()"]',
  };

  document.addEventListener("keydown", function (event) {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (!(target instanceof Element) || target.isContentEditable ||
        target.closest('textarea, select, input:not([type="radio"]):not([type="checkbox"]), [role="textbox"]') ||
        document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return;
    const panel = document.querySelector("#question-panel[data-question-id], #questions-container .question-stage");
    if (!panel || !panel.getClientRects().length) return;
    if (target.matches("input") && !target.closest("#question-panel .option-item, #questions-container .option")) return;

    const key = event.key;
    let control;
    if (Object.hasOwn(actions, key)) {
      if (event.shiftKey || (key === "Enter" && target.closest("button, a, summary"))) return;
      control = document.querySelector(actions[key]);
    } else {
      const options = Array.from(panel.querySelectorAll(".option-item input, .option-inline input"));
      if (/^[1-9]$/.test(key)) {
        control = options[Number(key) - 1];
      } else if (/^[a-z]$/i.test(key)) {
        const letter = key.toUpperCase();
        if (["true", "对"].includes(options[0]?.value)) {
          control = options[{ A: 0, B: 1, T: 0, F: 1 }[letter]];
        } else {
          control = options.find(input => input.value === letter);
        }
      }
    }
    if (!control) return;
    event.preventDefault();
    if (event.repeat || control.disabled) return;
    if (control.matches("input")) control.focus({ preventScroll: true });
    control.click();
  });

  document.addEventListener("DOMContentLoaded", function () {
    if (!matchMedia("(pointer: fine)").matches) return;
    function showHint() {
      const first = document.querySelector("#question-panel .option-item input, #questions-container .option-inline input");
      if (!first || document.querySelector(".keyboard-hint")) return;
      const hint = document.createElement("small");
      hint.className = "muted keyboard-hint";
      hint.textContent = (["true", "对"].includes(first.value)
        ? "1 / T 正确 · 2 / F 错误"
        : "按选项字母或数字选择") + " · Enter 提交 · ← → 切题";
      const list = first.closest(".options-list");
      if (list) list.after(hint);
      else first.closest(".option").before(hint);
    }
    const host = document.getElementById("questions-container") || document.body;
    new MutationObserver(showHint).observe(host, { childList: true, subtree: true });
    showHint();
  });
})();
