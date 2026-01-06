class WeatherPro {
  constructor() {
    this.STORAGE_KEY = "openweather_api_key";
    this.RECENT_SEARCHES_KEY = "weather_recent_searches";
    this.UNIT_KEY = "weather_unit_preference";
    this.REFRESH_INTERVAL = 10 * 60 * 1000; // 10 minutes
    
    this.currentUnit = localStorage.getItem(this.UNIT_KEY) || "metric";
    this.apiKey = localStorage.getItem(this.STORAGE_KEY) || "";
    this.recentSearches = JSON.parse(localStorage.getItem(this.RECENT_SEARCHES_KEY) || "[]");
    this.refreshTimer = null;
    this.refreshCountdown = 600; // 10 minutes in seconds
    this.lastUpdate = null;
    
    this.initializeElements();
    this.setupEventListeners();
    this.initApp();
  }

  initializeElements() {
    // UI Elements
    this.elements = {
      city: document.querySelector('.city span'),
      temp: document.querySelector('.temp'),
      icon: document.querySelector('.icon'),
      description: document.querySelector('.description'),
      humidity: document.querySelector('.humidity'),
      wind: document.querySelector('.wind'),
      pressure: document.querySelector('.pressure'),
      visibility: document.querySelector('.visibility'),
      feelsLike: document.querySelector('.feels-like span'),
      sunrise: document.getElementById('sunrise'),
      sunset: document.getElementById('sunset'),
      tempRange: document.getElementById('temp-range'),
      rain: document.getElementById('rain'),
      dateTime: document.querySelector('.date-time'),
      error: document.querySelector('.error'),
      weatherContainer: document.querySelector('.weather'),
      searchInput: document.querySelector('.search-bar'),
      searchButton: document.querySelector('.search-button'),
      apikeyInput: document.getElementById('apikey-input'),
      saveApikeyBtn: document.getElementById('save-apikey'),
      clearApikeyBtn: document.getElementById('clear-apikey'),
      toggleApikeyBtn: document.getElementById('toggle-apikey'),
      useLocationBtn: document.getElementById('use-location'),
      unitButtons: document.querySelectorAll('.unit-btn'),
      forecastContainer: document.getElementById('forecast-container'),
      recentList: document.getElementById('recent-list'),
      clearHistoryBtn: document.getElementById('clear-history'),
      refreshCountdown: document.getElementById('refresh-countdown'),
      manualRefreshBtn: document.getElementById('manual-refresh'),
      lastUpdated: document.getElementById('last-updated')
    };
  }

  setupEventListeners() {
    // Search
    this.elements.searchButton.addEventListener('click', () => this.searchWeather());
    this.elements.searchInput.addEventListener('keyup', (e) => {
      if (e.key === 'Enter') this.searchWeather();
    });

    // Location
    this.elements.useLocationBtn.addEventListener('click', () => this.getUserLocation());

    // API Key management
    this.elements.saveApikeyBtn.addEventListener('click', () => this.saveApiKey());
    this.elements.clearApikeyBtn.addEventListener('click', () => this.clearApiKey());
    this.elements.toggleApikeyBtn.addEventListener('click', () => this.toggleApiKeyVisibility());

    // Unit toggle
    this.elements.unitButtons.forEach(btn => {
      btn.addEventListener('click', (e) => this.switchUnit(e.target.dataset.unit));
    });

    // Recent searches
    this.elements.clearHistoryBtn.addEventListener('click', () => this.clearRecentSearches());

    // Refresh
    this.elements.manualRefreshBtn.addEventListener('click', () => this.refreshWeather());

    // Initialize recent searches list
    this.updateRecentSearchesList();
  }

  initApp() {
    // Set saved API key
    if (this.apiKey) {
      this.elements.apikeyInput.value = this.apiKey;
      this.fetchWeather("London"); // Default city
    } else {
      this.showError("Please enter your OpenWeather API key to get started.");
    }

    // Set active unit button
    this.elements.unitButtons.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.unit === this.currentUnit);
    });

    // Start auto-refresh countdown
    this.startRefreshCountdown();
  }

  async fetchWeather(city, lat = null, lon = null) {
    if (!this.apiKey) {
      this.showError("API key missing. Please enter your OpenWeather API key.");
      return;
    }

    this.setLoading(true);

    try {
      let url;
      if (lat !== null && lon !== null) {
        url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=${this.currentUnit}&appid=${this.apiKey}`;
      } else {
        url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=${this.currentUnit}&appid=${this.apiKey}`;
      }

      const response = await fetch(url);
      
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error("Invalid API key. Please check your API key.");
        } else if (response.status === 404) {
          throw new Error("City not found. Please check the city name.");
        } else {
          throw new Error(`Error ${response.status}: ${response.statusText}`);
        }
      }

      const currentData = await response.json();
      
      // Get forecast data
      const forecastData = await this.fetchForecast(currentData.coord.lat, currentData.coord.lon);
      
      // Update UI
      this.updateCurrentWeather(currentData);
      this.updateForecast(forecastData);
      
      // Add to recent searches
      this.addToRecentSearches(currentData.name, currentData.sys.country);
      
      // Update background
      this.updateBackground(currentData.weather[0].main);
      
      // Update last updated time
      this.updateLastUpdated();
      
      // Reset refresh countdown
      this.resetRefreshCountdown();
      
    } catch (error) {
      this.showError(error.message);
    } finally {
      this.setLoading(false);
    }
  }

  async fetchForecast(lat, lon) {
    const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=${this.currentUnit}&appid=${this.apiKey}`;
    
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to fetch forecast");
      
      const data = await response.json();
      return this.processForecastData(data);
    } catch (error) {
      console.error("Forecast error:", error);
      return null;
    }
  }

  processForecastData(data) {
    // Group forecasts by day
    const dailyForecasts = {};
    
    data.list.forEach(forecast => {
      const date = new Date(forecast.dt * 1000).toDateString();
      if (!dailyForecasts[date]) {
        dailyForecasts[date] = [];
      }
      dailyForecasts[date].push(forecast);
    });
    
    // Get one forecast per day (at 12:00 if available, otherwise first)
    const processed = [];
    const today = new Date().toDateString();
    
    Object.keys(dailyForecasts).forEach(date => {
      if (date === today || processed.length >= 5) return;
      
      const dayForecasts = dailyForecasts[date];
      const middayForecast = dayForecasts.find(f => {
        const hour = new Date(f.dt * 1000).getHours();
        return hour >= 11 && hour <= 14;
      }) || dayForecasts[0];
      
      processed.push({
        date,
        temp: middayForecast.main.temp,
        temp_min: Math.min(...dayForecasts.map(f => f.main.temp_min)),
        temp_max: Math.max(...dayForecasts.map(f => f.main.temp_max)),
        icon: middayForecast.weather[0].icon,
        description: middayForecast.weather[0].description
      });
    });
    
    return processed.slice(0, 5);
  }

  updateCurrentWeather(data) {
    const { name, sys, main, weather, wind, visibility, timezone } = data;
    
    // Basic info
    this.elements.city.textContent = `${name}, ${sys.country}`;
    this.elements.temp.textContent = `${Math.round(main.temp)}°${this.currentUnit === 'metric' ? 'C' : 'F'}`;
    this.elements.description.textContent = weather[0].description;
    this.elements.icon.src = `https://openweathermap.org/img/wn/${weather[0].icon}@2x.png`;
    this.elements.icon.alt = weather[0].description;
    
    // Details
    this.elements.humidity.textContent = `${main.humidity}%`;
    this.elements.wind.textContent = `${wind.speed} ${this.currentUnit === 'metric' ? 'km/h' : 'mph'}`;
    this.elements.pressure.textContent = `${main.pressure} hPa`;
    this.elements.visibility.textContent = `${(visibility / 1000).toFixed(1)} km`;
    this.elements.feelsLike.textContent = `${Math.round(main.feels_like)}°`;
    
    // Additional info
    this.elements.sunrise.textContent = this.formatTime(sys.sunrise, timezone);
    this.elements.sunset.textContent = this.formatTime(sys.sunset, timezone);
    this.elements.tempRange.textContent = `${Math.round(main.temp_min)}° / ${Math.round(main.temp_max)}°`;
    this.elements.rain.textContent = data.rain ? `${data.rain["1h"] || 0} mm` : "0 mm";
    
    // Date and time
    this.elements.dateTime.textContent = this.formatDateTime(timezone);
  }

  updateForecast(forecastData) {
    if (!forecastData) return;
    
    this.elements.forecastContainer.innerHTML = forecastData.map(day => `
      <div class="forecast-day">
        <div class="forecast-date">${new Date(day.date).toLocaleDateString('en-US', { weekday: 'short' })}</div>
        <img class="forecast-icon" src="https://openweathermap.org/img/wn/${day.icon}@2x.png" alt="${day.description}">
        <div class="forecast-temp">
          <span class="forecast-high">${Math.round(day.temp_max)}°</span> / 
          <span class="forecast-low">${Math.round(day.temp_min)}°</span>
        </div>
      </div>
    `).join('');
  }

  formatTime(timestamp, timezone) {
    const date = new Date((timestamp + timezone) * 1000);
    return date.toUTCString().split(' ')[4].slice(0, 5);
  }

  formatDateTime(timezone) {
    const now = new Date();
    const localTime = new Date(now.getTime() + timezone * 1000);
    
    return localTime.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  updateBackground(weatherCondition) {
    const backgrounds = {
      Clear: 'linear-gradient(135deg, #ffd700, #ff8c00)',
      Clouds: 'linear-gradient(135deg, #bdc3c7, #7f8c8d)',
      Rain: 'linear-gradient(135deg, #2c3e50, #3498db)',
      Snow: 'linear-gradient(135deg, #ecf0f1, #bdc3c7)',
      Thunderstorm: 'linear-gradient(135deg, #34495e, #2c3e50)',
      Drizzle: 'linear-gradient(135deg, #3498db, #2980b9)',
      Mist: 'linear-gradient(135deg, #7f8c8d, #95a5a6)',
      default: 'linear-gradient(135deg, #1a2980, #26d0ce)'
    };

    document.body.style.background = backgrounds[weatherCondition] || backgrounds.default;
  }

  searchWeather() {
    const city = this.elements.searchInput.value.trim();
    if (city) {
      this.fetchWeather(city);
      this.elements.searchInput.value = '';
    }
  }

  async getUserLocation() {
    if (!navigator.geolocation) {
      this.showError("Geolocation is not supported by your browser");
      return;
    }

    this.setLoading(true);
    
    try {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject);
      });
      
      const { latitude, longitude } = position.coords;
      await this.fetchWeather(null, latitude, longitude);
      
    } catch (error) {
      this.showError("Unable to retrieve your location. Please enable location services.");
    } finally {
      this.setLoading(false);
    }
  }

  switchUnit(unit) {
    if (this.currentUnit === unit) return;
    
    this.currentUnit = unit;
    localStorage.setItem(this.UNIT_KEY, unit);
    
    // Update UI
    this.elements.unitButtons.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.unit === unit);
    });
    
    // Refresh current city if available
    const currentCity = this.elements.city.textContent.split(',')[0];
    if (currentCity && currentCity !== '--') {
      this.fetchWeather(currentCity);
    }
  }

  saveApiKey() {
    const key = this.elements.apikeyInput.value.trim();
    if (!key) {
      this.showError("Please enter a valid API key");
      return;
    }
    
    this.apiKey = key;
    localStorage.setItem(this.STORAGE_KEY, key);
    
    // Hide API key input
    this.elements.apikeyInput.type = 'password';
    
    // Show success message
    this.showError("API key saved successfully!", "success");
    
    // Fetch default weather
    setTimeout(() => {
      this.fetchWeather("London");
    }, 1500);
  }

  clearApiKey() {
    this.apiKey = "";
    this.elements.apikeyInput.value = "";
    localStorage.removeItem(this.STORAGE_KEY);
    this.showError("API key cleared");
  }

  toggleApiKeyVisibility() {
    const input = this.elements.apikeyInput;
    const icon = this.elements.toggleApikeyBtn.querySelector('i');
    
    if (input.type === 'password') {
      input.type = 'text';
      icon.className = 'fas fa-eye-slash';
    } else {
      input.type = 'password';
      icon.className = 'fas fa-eye';
    }
  }

  addToRecentSearches(city, country) {
    const search = {
      city,
      country,
      timestamp: new Date().toISOString()
    };
    
    // Remove if already exists
    this.recentSearches = this.recentSearches.filter(s => 
      !(s.city === city && s.country === country)
    );
    
    // Add to beginning
    this.recentSearches.unshift(search);
    
    // Keep only last 10
    this.recentSearches = this.recentSearches.slice(0, 10);
    
    // Save to localStorage
    localStorage.setItem(this.RECENT_SEARCHES_KEY, JSON.stringify(this.recentSearches));
    
    // Update UI
    this.updateRecentSearchesList();
  }

  updateRecentSearchesList() {
    if (this.recentSearches.length === 0) {
      this.elements.recentList.innerHTML = '<li class="empty">No recent searches</li>';
      return;
    }
    
    this.elements.recentList.innerHTML = this.recentSearches.map(search => {
      const time = new Date(search.timestamp);
      const timeStr = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      
      return `
        <li onclick="weatherApp.fetchWeather('${search.city}')">
          <span>${search.city}, ${search.country}</span>
          <span class="recent-time">${timeStr}</span>
        </li>
      `;
    }).join('');
  }

  clearRecentSearches() {
    this.recentSearches = [];
    localStorage.removeItem(this.RECENT_SEARCHES_KEY);
    this.updateRecentSearchesList();
  }

  refreshWeather() {
    const currentCity = this.elements.city.textContent.split(',')[0];
    if (currentCity && currentCity !== '--') {
      this.fetchWeather(currentCity);
    }
  }

  startRefreshCountdown() {
    clearInterval(this.refreshTimer);
    
    this.refreshTimer = setInterval(() => {
      this.refreshCountdown--;
      
      const minutes = Math.floor(this.refreshCountdown / 60);
      const seconds = this.refreshCountdown % 60;
      
      this.elements.refreshCountdown.textContent = 
        `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
      
      if (this.refreshCountdown <= 0) {
        this.refreshWeather();
      }
    }, 1000);
  }

  resetRefreshCountdown() {
    this.refreshCountdown = 600; // 10 minutes
    this.startRefreshCountdown();
  }

  updateLastUpdated() {
    const now = new Date();
    this.lastUpdate = now;
    
    this.elements.lastUpdated.textContent = 
      `Last updated: ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }

  showError(message, type = 'error') {
    const errorEl = this.elements.error;
    errorEl.textContent = message;
    errorEl.className = 'error visible';
    
    if (type === 'success') {
      errorEl.style.background = 'rgba(39, 174, 96, 0.1)';
      errorEl.style.borderLeftColor = '#27ae60';
    } else {
      errorEl.style.background = 'rgba(231, 76, 60, 0.1)';
      errorEl.style.borderLeftColor = '#e74c3c';
    }
    
    // Auto-hide success messages
    if (type === 'success') {
      setTimeout(() => {
        errorEl.classList.remove('visible');
      }, 3000);
    }
  }

  setLoading(isLoading) {
    if (isLoading) {
      this.elements.weatherContainer.classList.add('loading');
    } else {
      this.elements.weatherContainer.classList.remove('loading');
    }
  }
}

// Initialize the app when DOM is loaded
let weatherApp;
document.addEventListener('DOMContentLoaded', () => {
  weatherApp = new WeatherPro();
});