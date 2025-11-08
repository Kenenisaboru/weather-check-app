

const STORAGE_KEY = "openweather_api_key";

const ui = {
  cityEl: () => document.querySelector(".city"),
  tempEl: () => document.querySelector(".temp"),
  iconEl: () => document.querySelector(".icon"),
  descEl: () => document.querySelector(".description"),
  humidityEl: () => document.querySelector(".humidity"),
  windEl: () => document.querySelector(".wind"),
  errorEl: () => document.querySelector(".error"),
  container: () => document.querySelector(".weather"),
  searchInput: () => document.querySelector(".search-bar"),
  searchButton: () => document.querySelector(".search-button"),
  apikeyInput: () => document.getElementById("apikey-input"),
  saveApikeyBtn: () => document.getElementById("save-apikey"),
  clearApikeyBtn: () => document.getElementById("clear-apikey"),
};

const weather = {
  baseUrl: "https://api.openweathermap.org/data/2.5/weather",

  getApiKey() {
    return localStorage.getItem(STORAGE_KEY) || "";
  },

  setApiKey(key) {
    if (key && key.trim()) {
      localStorage.setItem(STORAGE_KEY, key.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  },

  async fetchWeather(city) {
    const container = ui.container();
    const errorEl = ui.errorEl();
    errorEl.classList.remove("visible");
    errorEl.setAttribute("aria-hidden", "true");
    errorEl.textContent = "";

    const apiKey = this.getApiKey();
    if (!apiKey) {
      errorEl.textContent = "API key missing. Enter your OpenWeather API key below and click Save.";
      errorEl.classList.add("visible");
      errorEl.setAttribute("aria-hidden", "false");
      return;
    }

    if (!city || !city.trim()) {
      errorEl.textContent = "Please enter a city name.";
      errorEl.classList.add("visible");
      errorEl.setAttribute("aria-hidden", "false");
      return;
    }

    container.classList.add("loading");

    try {
      const url = `${this.baseUrl}?q=${encodeURIComponent(city.trim())}&units=metric&appid=${apiKey}`;
      const resp = await fetch(url);

      if (!resp.ok) {

        if (resp.status === 401) {
        
          throw new Error("Invalid API key. Please verify your API key in the field below.");
        } else if (resp.status === 404) {
          throw new Error("City not found. Please check the spelling.");
        } else {
          throw new Error(`Failed to fetch weather (status ${resp.status}).`);
        }
      }

      const data = await resp.json();
      this.displayWeather(data);
    } catch (err) {
      ui.errorEl().textContent = err.message || "An error occurred while fetching weather.";
      ui.errorEl().classList.add("visible");
      ui.errorEl().setAttribute("aria-hidden", "false");
      console.error(err);
    } finally {
      container.classList.remove("loading");
    }
  },

  displayWeather(data) {
    const { name } = data;
    const { icon, description } = data.weather[0] || {};
    const { temp, humidity } = data.main || {};
    const { speed } = data.wind || {};

    ui.cityEl().innerText = "Weather in " + (name || "—");
    ui.iconEl().src = icon ? `https://openweathermap.org/img/wn/${icon}@2x.png` : "";
    ui.iconEl().alt = description || "";
    ui.descEl().innerText = description || "—";
    ui.tempEl().innerText = typeof temp === "number" ? Math.round(temp) + "°C" : "--°C";
    ui.humidityEl().innerText = "Humidity: " + (humidity !== undefined ? humidity + "%" : "--");
    const speedKmh = typeof speed === "number" ? (speed * 3.6).toFixed(1) + " km/h" : "-- km/h";
    ui.windEl().innerText = "Wind speed: " + speedKmh;
    if (name) {
      document.body.style.backgroundImage = `url('https://source.unsplash.com/1600x900/?${encodeURIComponent(name)}')`;
    }
  },

  search() {
    const q = ui.searchInput().value;
    this.fetchWeather(q);
  },
};
document.addEventListener("DOMContentLoaded", () => {

  const storedKey = weather.getApiKey();
  if (storedKey) {
    ui.apikeyInput().value = storedKey;
  }
  ui.saveApikeyBtn().addEventListener("click", () => {
    const val = ui.apikeyInput().value;
    if (!val || !val.trim()) {
      alert("Please enter a valid API key (non-empty).");
      return;
    }
    weather.setApiKey(val);
    alert("API key saved to localStorage. Now you can search for cities.");
  });

 
  ui.clearApikeyBtn().addEventListener("click", () => {
    ui.apikeyInput().value = "";
    weather.setApiKey("");
    alert("API key cleared from localStorage.");
  });


  ui.searchButton().addEventListener("click", () => weather.search());
  ui.searchInput().addEventListener("keyup", (e) => {
    if (e.key === "Enter") weather.search();
  });


  if (storedKey) {
    weather.fetchWeather("Ethiopia");
  } else {
    ui.errorEl().textContent = "API key missing. Enter your OpenWeather API key below and click Save.";
    ui.errorEl().classList.add("visible");
    ui.errorEl().setAttribute("aria-hidden", "false");
  }
});