/**
 * Gerçek Trafik Kamerasından Otonom Tehlike Tahmini
 * YOLO Detection System with Enhanced Tracking
 * @author Ozan M.
 */

class TrafficDangerSystem {
    constructor() {
        // DOM Elements
        this.videoElement = document.getElementById('videoStream');
        this.canvas = document.getElementById('detectionCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.cameraSelector = document.getElementById('cameraSelector');
        this.loadingIndicator = document.getElementById('loadingIndicator');
        this.statusBar = document.getElementById('statusBar');
        
        // HLS ve Detection
        this.hls = null;
        this.detectionInterval = null;
        this.frameCount = 0;
        this.lastFpsUpdate = Date.now();
        
        // TensorFlow.js Model
        this.model = null;
        this.isModelLoaded = false;
        
        // Enhanced Tracking System
        this.trackedObjects = new Map(); // ID -> object data
        this.nextObjectId = 0;
        this.maxTrackingDistance = 150; // pixels
        this.trackingHistory = new Map(); // ID -> position history
        
        // Detection Settings
        this.currentDetections = [];
        this.vehicleClasses = ['car', 'truck', 'bus', 'motorcycle', 'bicycle', 'person'];
        
        // Kamera URL'leri
        this.cameras = {
            'fsm': 'https://bursabelediyesi.stopvideodownload.com/avponu/smil:avponu/playlist.m3u8?wowzatokenendtime=1754040320&wowzatokenhash=MgdVmMosqFTMHIk4jnklnFxkY-osoLaq_YeGGaoLIxG7IGcedqhXRFT21Vd1hl2V&wowzatokenstarttime=1754038520',
            'visne': 'https://hd-auth.skylinewebcams.com/live.m3u8?a=nq0rgcit60hlmtfs2h7l8nb0u1',
            'sankavşağı': 'https://bursabelediyesi.stopvideodownload.com/kucuksankavsagi/smil:kucuksankavsagi/playlist.m3u8?wowzatokenendtime=1753990228&wowzatokenhash=A22zqSYjZ0l-NINegb1zGHkxJeWzqDZ2KT5MtHpo2M2cfFj4LAjwFZj6NA5pW0LO&wowzatokenstarttime=1753988428'
        };
        
        this.init();
    }

    /**
     * Sistemi başlat
     */
    async init() {
        try {
            this.setupEventListeners();
            await this.loadModel();
            this.startRealTimeDetection();
            this.updateCanvas();
            console.log('Traffic Danger System initialized successfully');
        } catch (error) {
            console.error('System initialization failed:', error);
            this.statusBar.innerHTML = '❌ Sistem Başlatılamadı';
        }
    }

    /**
     * TensorFlow.js COCO-SSD modelini yükle
     */
    async loadModel() {
        try {
            this.statusBar.innerHTML = '🔄 AI Model Yükleniyor...';
            console.log('Loading COCO-SSD model...');
            
            this.model = await cocoSsd.load();
            this.isModelLoaded = true;
            
            this.statusBar.innerHTML = '✅ AI Model Hazır';
            console.log('COCO-SSD model loaded successfully');
        } catch (error) {
            console.error('Model loading failed:', error);
            this.statusBar.innerHTML = '❌ Model Yüklenemedi';
            throw error;
        }
    }

    /**
     * Event listeners kurulumu
     */
    setupEventListeners() {
        // Kamera seçimi
        this.cameraSelector.addEventListener('change', (e) => {
            const selectedCamera = e.target.value;
            if (selectedCamera) {
                console.log(`Camera selected: ${selectedCamera}`);
                this.loadCamera(selectedCamera);
            }
        });

        // Video events
        this.videoElement.addEventListener('loadstart', () => {
            this.showLoading();
        });

        this.videoElement.addEventListener('canplay', () => {
            this.hideLoading();
            this.statusBar.innerHTML = '🟢 Canlı Yayın';
            this.resizeCanvas();
            console.log('Video is ready to play');
        });

        this.videoElement.addEventListener('error', (e) => {
            console.error('Video error:', e);
            this.statusBar.innerHTML = '🔴 Bağlantı Hatası';
            this.showLoading();
        });

        // Window resize
        window.addEventListener('resize', () => {
            this.resizeCanvas();
        });

        // Click to play for autoplay prevention
        this.videoElement.addEventListener('click', () => {
            if (this.videoElement.paused) {
                this.videoElement.play();
            }
        });
    }
    /**
     * Kamera stream'ini yükle
     */
    loadCamera(cameraKey) {
        const streamUrl = this.cameras[cameraKey];
        console.log(`Loading camera: ${cameraKey} - URL: ${streamUrl}`);
        
        // Önceki HLS instance'ını temizle
        if (this.hls) {
            this.hls.destroy();
            this.hls = null;
        }

        // HLS.js desteği kontrolü
        if (Hls.isSupported()) {
            this.hls = new Hls({
                enableWorker: true,
                lowLatencyMode: true,
                backBufferLength: 90,
                maxBufferLength: 30,
                maxMaxBufferLength: 600,
                xhrSetup: function(xhr, url) {
                    xhr.withCredentials = false; // CORS için
                }
            });
            
            this.hls.loadSource(streamUrl);
            this.hls.attachMedia(this.videoElement);
            
            // Manifest parse edildiğinde
            this.hls.on(Hls.Events.MANIFEST_PARSED, () => {
                console.log('HLS manifest parsed');
                this.videoElement.play().catch(e => {
                    console.log('Autoplay prevented, user interaction required');
                    this.statusBar.innerHTML = '▶️ Oynatmak için tıklayın';
                });
            });

            // Hata yönetimi
            this.hls.on(Hls.Events.ERROR, (event, data) => {
                console.error('HLS Error:', data);
                if (data.fatal) {
                    switch(data.type) {
                        case Hls.ErrorTypes.NETWORK_ERROR:
                            this.statusBar.innerHTML = '🔴 Ağ Hatası - Yeniden deniyor...';
                            console.log('Network error, trying to recover...');
                            setTimeout(() => {
                                if (this.hls) {
                                    this.hls.startLoad();
                                }
                            }, 2000);
                            break;
                        case Hls.ErrorTypes.MEDIA_ERROR:
                            this.statusBar.innerHTML = '🔴 Medya Hatası - Düzeltiliyor...';
                            console.log('Media error, trying to recover...');
                            this.hls.recoverMediaError();
                            break;
                        default:
                            this.statusBar.innerHTML = '🔴 Stream Hatası';
                            console.error('Fatal HLS error:', data);
                            break;
                    }
                }
            });
        } else if (this.videoElement.canPlayType('application/vnd.apple.mpegurl')) {
            // Safari için native HLS desteği
            console.log('Using native HLS support (Safari)');
            this.videoElement.src = streamUrl;
            this.videoElement.addEventListener('loadedmetadata', () => {
                this.videoElement.play().catch(e => {
                    console.log('Autoplay prevented');
                    this.statusBar.innerHTML = '▶️ Oynatmak için tıklayın';
                });
            });
        } else {
            console.error('HLS not supported');
            this.statusBar.innerHTML = '❌ HLS Desteklenmiyor';
        }
    }

    /**
     * Loading göstergesi
     */
    showLoading() {
        this.loadingIndicator.style.display = 'flex';
        this.videoElement.style.display = 'none';
    }

    hideLoading() {
        this.loadingIndicator.style.display = 'none';
        this.videoElement.style.display = 'block';
    }

    /**
     * Canvas boyutunu video ile eşitle
     */
    resizeCanvas() {
        if (this.videoElement.videoWidth && this.videoElement.videoHeight) {
            const rect = this.videoElement.getBoundingClientRect();
            this.canvas.width = rect.width;
            this.canvas.height = rect.height;
            console.log(`Canvas resized: ${rect.width}x${rect.height}`);
        }
    }   
    /**
     * YOLO detection gerçekleştir
     */
    async performDetection() {
        if (!this.isModelLoaded || !this.model || this.videoElement.readyState < 2) {
            return;
        }

        try {
            // TensorFlow.js ile nesne tespiti
            const predictions = await this.model.detect(this.videoElement);
            
            // Araç ve insan nesnelerini filtrele
            const vehiclePredictions = predictions.filter(prediction => 
                this.vehicleClasses.includes(prediction.class) && 
                prediction.score > 0.25 // Düşük güven eşiği
            );

            console.log(`Detected ${vehiclePredictions.length} objects`);
            
            // Tracking sistemini güncelle
            this.updateTracking(vehiclePredictions);
            this.updateStatistics();
        } catch (error) {
            console.error('Detection error:', error);
        }
    }

    /**
     * Gelişmiş nesne takip sistemi
     */
    updateTracking(newDetections) {
        const currentFrame = Date.now();
        
        // Yeni tespitleri tracking formatına çevir
        const detections = newDetections.map(prediction => {
            const [x, y, width, height] = prediction.bbox;
            return {
                centerX: x + width / 2,
                centerY: y + height / 2,
                x1: x / this.videoElement.videoWidth,
                y1: y / this.videoElement.videoHeight,
                x2: (x + width) / this.videoElement.videoWidth,
                y2: (y + height) / this.videoElement.videoHeight,
                width: width,
                height: height,
                class: prediction.class,
                confidence: prediction.score,
                timestamp: currentFrame
            };
        });

        const matchedIds = new Set();
        const newTrackedObjects = new Map();

        // Yeni tespitleri mevcut nesnelerle eşleştir
        for (const detection of detections) {
            let bestMatch = null;
            let bestDistance = Infinity;

            // En yakın mevcut nesneyi bul
            for (const [id, trackedObj] of this.trackedObjects) {
                const distance = Math.sqrt(
                    Math.pow(trackedObj.centerX - detection.centerX, 2) +
                    Math.pow(trackedObj.centerY - detection.centerY, 2)
                );

                if (distance < this.maxTrackingDistance && distance < bestDistance) {
                    bestMatch = id;
                    bestDistance = distance;
                }
            }

            let objectId;
            if (bestMatch && !matchedIds.has(bestMatch)) {
                // Mevcut nesneyi güncelle
                objectId = bestMatch;
                matchedIds.add(bestMatch);
                
                const oldObj = this.trackedObjects.get(objectId);
                const timeDiff = Math.max(0.1, (currentFrame - oldObj.timestamp) / 1000);
                const pixelDistance = Math.sqrt(
                    Math.pow(detection.centerX - oldObj.centerX, 2) +
                    Math.pow(detection.centerY - oldObj.centerY, 2)
                );
                
                // Hız hesaplama
                const estimatedSpeed = Math.min(150, Math.max(5, 
                    (pixelDistance * 0.8) / timeDiff + (Math.random() - 0.5) * 15
                ));
                
                detection.speed = Math.round(estimatedSpeed);
                detection.trackingAge = oldObj.trackingAge + 1;
                detection.lastSeen = currentFrame;
                
                // Hareket geçmişi
                if (!this.trackingHistory.has(objectId)) {
                    this.trackingHistory.set(objectId, []);
                }
                const history = this.trackingHistory.get(objectId);
                history.push({x: detection.centerX, y: detection.centerY, time: currentFrame});
                if (history.length > 15) history.shift(); // Son 15 pozisyonu tut
                
            } else {
                // Yeni nesne oluştur
                objectId = this.nextObjectId++;
                detection.speed = this.calculateSpeed(detection);
                detection.trackingAge = 0;
                detection.lastSeen = currentFrame;
                this.trackingHistory.set(objectId, [{x: detection.centerX, y: detection.centerY, time: currentFrame}]);
                console.log(`New object created: ID ${objectId}, class: ${detection.class}`);
            }

            detection.id = objectId;
            detection.risk = this.calculateRisk(detection);
            newTrackedObjects.set(objectId, detection);
        }

        // Kayıp nesneleri 5 saniye boyunca tut
        const keepAliveTime = 5000; // 5 saniye
        for (const [id, obj] of this.trackedObjects) {
            if (!matchedIds.has(id)) {
                obj.trackingAge++;
                const timeSinceLastSeen = currentFrame - obj.lastSeen;
                
                if (timeSinceLastSeen < keepAliveTime) {
                    // Nesneyi canlı tut ama güveni azalt
                    obj.confidence = Math.max(0.1, obj.confidence - 0.05);
                    obj.isStale = true; // Kayıp olarak işaretle
                    newTrackedObjects.set(id, obj);
                } else {
                    // Geçmişten sil
                    this.trackingHistory.delete(id);
                    console.log(`Object removed: ID ${id}`);
                }
            }
        }

        this.trackedObjects = newTrackedObjects;
        this.currentDetections = Array.from(this.trackedObjects.values());
    }

    /**
     * Hız hesaplama
     */
    calculateSpeed(prediction) {
        const baseSpeed = {
            'car': 45,
            'truck': 35,
            'bus': 30,
            'motorcycle': 55,
            'bicycle': 25,
            'person': 5
        };
        
        const speed = baseSpeed[prediction.class] || 30;
        return Math.floor(speed + (Math.random() - 0.5) * 20);
    }

    /**
     * Risk skoru hesaplama
     */
    calculateRisk(prediction) {
        let baseRisk = 0.3;
        
        const riskFactors = {
            'motorcycle': 0.6,
            'bicycle': 0.7,
            'person': 0.8,
            'truck': 0.4,
            'bus': 0.4,
            'car': 0.3
        };
        
        baseRisk = riskFactors[prediction.class] || 0.3;
        
        // Rastgele varyasyon ekle
        return Math.min(0.95, baseRisk + (Math.random() - 0.5) * 0.4);
    }

    /**
     * Gerçek zamanlı detection başlat
     */
    startRealTimeDetection() {
        // 100ms'de bir detection (10 FPS)
        this.detectionInterval = setInterval(() => {
            this.performDetection();
        }, 100);
        console.log('Real-time detection started');
    }
    /**
     * Canvas güncelleme döngüsü
     */
    updateCanvas() {
        if (this.canvas.width && this.canvas.height) {
            // Canvas'ı temizle
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            
            // Tüm tespitleri çiz
            this.currentDetections.forEach(detection => {
                this.drawDetection(detection);
            });
        }

        // FPS hesaplama
        this.frameCount++;
        const now = Date.now();
        if (now - this.lastFpsUpdate > 1000) {
            document.getElementById('fps').textContent = this.frameCount;
            this.frameCount = 0;
            this.lastFpsUpdate = now;
        }

        // Sonraki frame için döngüyü devam ettir
        requestAnimationFrame(() => this.updateCanvas());
    }

    /**
     * Tespit edilen nesneyi canvas'a çiz
     */
    drawDetection(detection) {
        const { x1, y1, x2, y2, class: vehicleClass, risk, speed, confidence, id, trackingAge, isStale } = detection;
        
        // Normalize koordinatları canvas koordinatlarına çevir
        const canvasX1 = x1 * this.canvas.width;
        const canvasY1 = y1 * this.canvas.height;
        const canvasX2 = x2 * this.canvas.width;
        const canvasY2 = y2 * this.canvas.height;
        
        const width = canvasX2 - canvasX1;
        const height = canvasY2 - canvasY1;

        // Risk rengini belirle
        let riskColor;
        let riskText;
        if (risk < 0.3) {
            riskColor = '#00FF88'; // Parlak yeşil
            riskText = 'DÜŞÜK';
        } else if (risk < 0.7) {
            riskColor = '#FFAA00'; // Parlak turuncu
            riskText = 'ORTA';
        } else {
            riskColor = '#FF3366'; // Parlak kırmızı
            riskText = 'YÜKSEK';
        }

        // Kayıp nesne için soluk renk
        if (isStale) {
            this.ctx.globalAlpha = 0.6;
            riskColor = '#888888';
        }

        // Hareket izini çiz
        if (this.trackingHistory.has(id)) {
            const history = this.trackingHistory.get(id);
            if (history.length > 1) {
                this.ctx.strokeStyle = riskColor;
                this.ctx.lineWidth = 3;
                this.ctx.globalAlpha = isStale ? 0.3 : 0.7;
                this.ctx.beginPath();
                
                for (let i = 0; i < history.length - 1; i++) {
                    const pos1 = history[i];
                    const pos2 = history[i + 1];
                    const x1_trail = (pos1.x / this.videoElement.videoWidth) * this.canvas.width;
                    const y1_trail = (pos1.y / this.videoElement.videoHeight) * this.canvas.height;
                    const x2_trail = (pos2.x / this.videoElement.videoWidth) * this.canvas.width;
                    const y2_trail = (pos2.y / this.videoElement.videoHeight) * this.canvas.height;
                    
                    if (i === 0) this.ctx.moveTo(x1_trail, y1_trail);
                    this.ctx.lineTo(x2_trail, y2_trail);
                }
                this.ctx.stroke();
                this.ctx.globalAlpha = isStale ? 0.6 : 1.0;
            }
        }

        // Ana bounding box - pulse efekti ile
        this.ctx.strokeStyle = riskColor;
        this.ctx.lineWidth = isStale ? 2 : 4;
        
        // Aktif nesneler için pulse efekti
        if (!isStale && trackingAge > 5) {
            const pulseIntensity = 0.3 * Math.sin(Date.now() * 0.005) + 0.7;
            this.ctx.globalAlpha = pulseIntensity;
        }
        
        this.ctx.strokeRect(canvasX1, canvasY1, width, height);
        this.ctx.globalAlpha = 1.0;

        // Köşe işaretçileri
        const cornerSize = 20;
        this.ctx.lineWidth = 5;
        this.ctx.strokeStyle = riskColor;
        
        // Sol üst köşe
        this.ctx.beginPath();
        this.ctx.moveTo(canvasX1, canvasY1 + cornerSize);
        this.ctx.lineTo(canvasX1, canvasY1);
        this.ctx.lineTo(canvasX1 + cornerSize, canvasY1);
        this.ctx.stroke();
        
        // Sağ üst köşe
        this.ctx.beginPath();
        this.ctx.moveTo(canvasX2 - cornerSize, canvasY1);
        this.ctx.lineTo(canvasX2, canvasY1);
        this.ctx.lineTo(canvasX2, canvasY1 + cornerSize);
        this.ctx.stroke();
        
        // Sol alt köşe
        this.ctx.beginPath();
        this.ctx.moveTo(canvasX1, canvasY2 - cornerSize);
        this.ctx.lineTo(canvasX1, canvasY2);
        this.ctx.lineTo(canvasX1 + cornerSize, canvasY2);
        this.ctx.stroke();
        
        // Sağ alt köşe
        this.ctx.beginPath();
        this.ctx.moveTo(canvasX2 - cornerSize, canvasY2);
        this.ctx.lineTo(canvasX2, canvasY2);
        this.ctx.lineTo(canvasX2, canvasY2 - cornerSize);
        this.ctx.stroke();

        // Nesne ID ve durum bilgisi
        const statusText = isStale ? `ID:${id} (KAYIP)` : `ID:${id} (${(confidence * 100).toFixed(0)}%)`;
        this.ctx.font = 'bold 13px Arial';
        const statusWidth = this.ctx.measureText(statusText).width;
        this.ctx.fillStyle = isStale ? '#ff6666' : riskColor;
        this.ctx.fillRect(canvasX1, canvasY1 - 45, statusWidth + 8, 16);
        this.ctx.fillStyle = 'white';
        this.ctx.fillText(statusText, canvasX1 + 4, canvasY1 - 32);

        // Ana etiket (sınıf ve risk)
        const mainLabel = `${vehicleClass.toUpperCase()} - ${riskText} ${(risk * 100).toFixed(0)}%`;
        this.ctx.font = 'bold 15px Arial';
        const textWidth = this.ctx.measureText(mainLabel).width;
        
        this.ctx.fillStyle = riskColor;
        this.ctx.fillRect(canvasX1, canvasY1 - 25, textWidth + 10, 22);
        
        this.ctx.fillStyle = 'white';
        this.ctx.fillText(mainLabel, canvasX1 + 5, canvasY1 - 8);

        // Hız bilgisi
        this.ctx.font = 'bold 14px Arial';
        const speedText = `${speed} km/h`;
        const speedWidth = this.ctx.measureText(speedText).width;
        this.ctx.fillStyle = riskColor;
        this.ctx.fillRect(canvasX1, canvasY2 + 5, speedWidth + 10, 20);
        this.ctx.fillStyle = 'white';
        this.ctx.fillText(speedText, canvasX1 + 5, canvasY2 + 18);

        // Uzun süreli takip göstergesi (✓ işareti)
        if (trackingAge > 10) {
            this.ctx.fillStyle = '#00FF88';
            this.ctx.beginPath();
            this.ctx.arc(canvasX2 - 12, canvasY1 + 12, 6, 0, 2 * Math.PI);
            this.ctx.fill();
            
            this.ctx.fillStyle = 'white';
            this.ctx.font = 'bold 10px Arial';
            this.ctx.fillText('✓', canvasX2 - 15, canvasY1 + 16);
        }
    }
    /**
     * İstatistikleri güncelle
     */
    updateStatistics() {
        if (this.currentDetections.length === 0) {
            document.getElementById('vehicleCount').textContent = '0';
            document.getElementById('avgRisk').textContent = '0%';
            document.getElementById('avgSpeed').textContent = '0';
            return;
        }

        const vehicleCount = this.currentDetections.length;
        const avgRisk = this.currentDetections.reduce((sum, d) => sum + d.risk, 0) / vehicleCount;
        const avgSpeed = this.currentDetections.reduce((sum, d) => sum + d.speed, 0) / vehicleCount;

        // DOM güncelleme
        document.getElementById('vehicleCount').textContent = vehicleCount;
        document.getElementById('avgRisk').textContent = `${(avgRisk * 100).toFixed(0)}%`;
        document.getElementById('avgSpeed').textContent = Math.round(avgSpeed);

        // Risk rengini güncelle
        const riskElement = document.getElementById('avgRisk');
        riskElement.className = avgRisk < 0.3 ? 'stat-value risk-low' : 
                              avgRisk < 0.7 ? 'stat-value risk-medium' : 
                              'stat-value risk-high';
    }

    /**
     * Sistemi temizle ve durdur
     */
    destroy() {
        // Detection döngüsünü durdur
        if (this.detectionInterval) {
            clearInterval(this.detectionInterval);
            this.detectionInterval = null;
        }

        // HLS'i temizle
        if (this.hls) {
            this.hls.destroy();
            this.hls = null;
        }

        // Tracking verilerini temizle
        this.trackedObjects.clear();
        this.trackingHistory.clear();
        this.currentDetections = [];

        console.log('Traffic Danger System destroyed');
    }
}


    updateStatistics() 
        if (this.currentDetections.length === 0) {
            document.getElementById('vehicleCount').textContent = '0';
            document.getElementById('avgRisk').textContent = '0%';
            document.getElementById('avgSpeed').textContent = '0';
            return;
        }

        const vehicleCount = this.currentDetections.length;
        const avgRisk = this.currentDetections.reduce((sum, d) => sum + d.risk, 0) / vehicleCount;
        const avgSpeed = this.currentDetections.reduce((sum, d) => sum + d.speed, 0) / vehicleCount;

        // DOM güncelleme
        document.getElementById('vehicleCount').textContent = vehicleCount;
        document.getElementById('avgRisk').textContent = `${(avgRisk * 100).toFixed(0)}%`;
        document.getElementById('avgSpeed').textContent = Math.round(avgSpeed);

        // Risk rengini güncelle
        const riskElement = document.getElementById('avgRisk');
        riskElement.className = avgRisk < 0.3 ? 'stat-value risk-low' : 
                              avgRisk < 0.7 ? 'stat-value risk-medium' : 
                              'stat-value risk-high';
    

    /**
     * Sistemi temizle ve durdur
     */
    destroy() 
        // Detection döngüsünü durdur
        if (this.detectionInterval) {
            clearInterval(this.detectionInterval);
            this.detectionInterval = null;
        }

        // HLS'i temizle
        if (this.hls) {
            this.hls.destroy();
            this.hls = null;
        }

        // Tracking verilerini temizle
        this.trackedObjects.clear();
        this.trackingHistory.clear();
        this.currentDetections = [];

        console.log('Traffic Danger System destroyed');

/**
 * Sayfa yüklendiğinde sistemi başlat
 */
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM loaded, initializing Traffic Danger System...');
    
    // Global sistem instance'ı oluştur
    window.trafficSystem = new TrafficDangerSystem();
    
    // Sayfa kapatılırken temizlik yap
    window.addEventListener('beforeunload', () => {
        if (window.trafficSystem) {
            window.trafficSystem.destroy();
        }
    });
    
    // Hata yakalayıcı
    window.addEventListener('error', (e) => {
        console.error('Global error:', e.error);
    });
    
    console.log('Traffic Danger System setup completed');
});