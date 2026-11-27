      /* =================================
   Competition Configuration
================================= */

window.COMPETITION_CONFIG = {

  title: "المسابقة الدينية",
  
  periods: [
  
      {
          id: "sunday",
          day: "الاثنين",
          label: "11 صباحًا - 4 مساءً",
          start: "11:00",
          end: "16:00"
      },
  
      {
          id: "monday",
          day: "الاربعاء",
          label: "11 صباحًا - 4 مساءً",
          start: "11:00",
          end: "16:00"
      },
  
      {
          id: "tuesday",
          day: "الثلاثاء",
          label: "11 ظهرًا - 4 مساءً",
          start: "11:00",
          end: "16:00"
      }
  
  ]
  
  };
  
  
  /* =================================
  DOM Elements
  ================================= */
  
  const successPopup = document.getElementById("successPopup");
const successConfirm = document.getElementById("successConfirm");

  const form = document.getElementById("registrationForm");
  
  const submitButton = form.querySelector('button[type="submit"]');

  const periodInputs = document.querySelectorAll(
  'input[name="period"]'
  );
  
  const arrivalBox = document.getElementById("arrivalTimeBox");
  
  const arrivalInput = document.getElementById("arrivalTime");
  
  const periodDescription = document.getElementById("periodDescription");
  
  const formMessage = document.getElementById("formMessage");
  const API_URL = "https://asu-science-rover-3o4z.vercel.app/api/registration";

  
  /* =================================
  Display Competition Data
  ================================= */
  
  document.getElementById("currentYear").textContent =
  new Date().getFullYear();
  
  // document.getElementById("pageTitle").textContent = window.COMPETITION_CONFIG.title;
  
  
  /* =================================
  Period Selection
  ================================= */
  
  periodInputs.forEach(input => {
  
  input.addEventListener("change", function () {
      const selectedPeriod =
          window.COMPETITION_CONFIG.periods.find(
              period => period.id === this.value
          );
  
      if (!selectedPeriod) return;
  
      // Show arrival time field
  
      arrivalBox.classList.add("active");
  
      arrivalInput.disabled = false;
  
      arrivalInput.required = true;
  
      arrivalInput.value = "";
  
      // Set allowed time range
  
      arrivalInput.min = selectedPeriod.start;
  
      arrivalInput.max = selectedPeriod.end;
  
      // Update description
  
      periodDescription.textContent =
          `الفترة المختارة: ${selectedPeriod.day} - ${selectedPeriod.label}`;
  });
  });
  
  
  /* =================================
  Form Submission
  ================================= */
  
  successConfirm.addEventListener("click", function () {
    window.location.reload();
});

  form.addEventListener("submit", async function (event) {
  
  event.preventDefault();
  
  formMessage.className = "form-message";
  formMessage.textContent = "";
  
  if (!form.reportValidity()) return;
  
  
  const formData = new FormData(form);
  
  const selectedPeriodId = formData.get("period");
  
  const selectedPeriod =
      window.COMPETITION_CONFIG.periods.find(
          period => period.id === selectedPeriodId
      );
  
  const arrivalTime = formData.get("arrivalTime");
  
  
  // Check selected period
  
  if (!selectedPeriod) {
  
      showMessage("من فضلك اختار فترة الحضور.", "error");
  
      return;
  
  }
  
  
  // Check arrival time
  
  if (
      arrivalTime < selectedPeriod.start ||
      arrivalTime > selectedPeriod.end
  ) {
  
      showMessage(
          "ساعة الحضور لازم تكون داخل الفترة المختارة.",
          "error"
      );
  
      arrivalInput.focus();
  
      return;
  
  }
  
  
  // Collect registration data
  const COMPETITION_ID = "Regi. Competition."
  const registrationData = {
      eventId: COMPETITION_ID,
      name: formData.get("name").trim(),
  
      phone: formData.get("phone").trim(),
  
      college: formData.get("college").trim(),
  
      academicYear: formData.get("academicYear"),
  
      isMember: formData.get("isMember"),
  
      program: formData.get("program").trim(),
  
      period: selectedPeriod.day,
  
      periodTime: selectedPeriod.label,
  
      arrivalTime: arrivalTime
  
  };
  
  
  try {

    const response = await fetch(API_URL, {
        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify(registrationData)
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            result.message || "حدث خطأ أثناء التسجيل."
        );
    }

    successPopup.classList.add("active");

    // showMessage(
    //     result.message || "تم تسجيل مشاركتك بنجاح! بالتوفيق ❤️",
    //     "success"
    // );

    form.reset();

    submitButton.querySelector("span").textContent =
        "تم التسجيل بنجاح";

    // Keep the button disabled after successful registration
    // to prevent accidental duplicate submissions.

} catch (error) {

    console.error("Registration Error:", error);

    showMessage(
        error.message || "تعذر الاتصال بالخادم، حاول مرة أخرى.",
        "error"
    );

    submitButton.disabled = false;

    submitButton.querySelector("span").textContent =
        "تأكيد التسجيل";
}

});