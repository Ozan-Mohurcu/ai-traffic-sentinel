// 📡 Mock Kafka Stream - Gerçek Zamanlı Veri Akışı Simülatörü

class MockKafkaProducer {
    constructor(config = {}) {
        this.config = {
            brokers: ['localhost:9092'],
            clientId: 'traffic-danger-system',
            topic: 'traffic-detections',
            batchSize: 10,
            lingerMs: 100,
            ...config
        };
        
        this.isProducing = false;
        this.messageQueue = [];
        this.consumers = [];
        this.statistics = {
            messagesSent: 0,
            bytesTransferred: 0,
            errors: 0,
            startTime: Date.now()
        };
        
        console.log("📡 Mock Kafka Producer başlatıldı");
    }

    // 📤 Mesaj gönderme
    async produce(topic, message) {
        try {
            const kafkaMessage = {
                timestamp: Date.now(),
                topic: topic,
                partition: Math.floor(Math.random() * 3), // 3 partition simülasyonu
                offset: this.statistics.messagesSent,
                key: message.camera_id || 'default',
                value: JSON.stringify(message),
                headers: {
                    'content-type': 'application/json',
                    'producer-id': this.config.clientId,
                    'schema-version': '1.0'
                }
            };

            // Mesajı kuyruğa ekle
            this.messageQueue.push(kafkaMessage);
            
            // İstatistikleri güncelle
            this.statistics.messagesSent++;
            this.statistics.bytesTransferred += JSON.stringify(kafkaMessage).length;
            
            // Consumer'lara bildir
            this.notifyConsumers(kafkaMessage);
            
            // Simüle edilmiş network gecikme
            await this.simulateNetworkLatency();
            
            return {
                topic: kafkaMessage.topic,
                partition: kafkaMessage.partition,
                offset: kafkaMessage.offset,
                timestamp: kafkaMessage.timestamp
            };
            
        } catch (error) {
            this.statistics.errors++;
            console.error("❌ Kafka produce hatası:", error);
            throw error;
        }
    }

    // 📥 Consumer'ları bilgilendir
    notifyConsumers(message) {
        this.consumers.forEach(consumer => {
            try {
                if (consumer.topics.includes(message.topic)) {
                    consumer.callback(message);
                }
            } catch (error) {
                console.error("❌ Consumer notification hatası:", error);
            }
        });
    }

    // ⏱️ Network gecikmesi simülasyonu
    async simulateNetworkLatency() {
        const latency = 5 + Math.random() * 15; // 5-20ms
        return new Promise(resolve => setTimeout(resolve, latency));
    }

    // 🔄 Batch processing simülasyonu
    startBatchProducing() {
        if (this.isProducing) return;
        
        this.isProducing = true;
        console.log("🔄 Kafka batch processing başlatıldı");
        
        setInterval(() => {
            if (this.messageQueue.length >= this.config.batchSize) {
                this.processBatch();
            }
        }, this.config.lingerMs);
    }

    processBatch() {
        const batch = this.messageQueue.splice(0, this.config.batchSize);
        console.log(`📦 Batch işlendi: ${batch.length} mesaj`);
        
        // Batch başarı simülasyonu
        batch.forEach(message => {
            if (Math.random() < 0.02) { // %2 hata oranı
                this.statistics.errors++;
                console.warn("⚠️ Batch'te mesaj hatası:", message.offset);
            }
        });
    }

    // 📊 İstatistikleri al
    getStatistics() {
        const uptime = Date.now() - this.statistics.startTime;
        const throughput = this.statistics.messagesSent / (uptime / 1000);
        
        return {
            ...this.statistics,
            uptime: uptime,
            throughputPerSecond: throughput.toFixed(2),
            averageMessageSize: this.statistics.messagesSent > 0 
                ? Math.round(this.statistics.bytesTransferred / this.statistics.messagesSent)
                : 0,
            errorRate: (this.statistics.errors / this.statistics.messagesSent * 100).toFixed(2) + '%'
        };
    }
}

class MockKafkaConsumer {
    constructor(config = {}) {
        this.config = {
            groupId: 'traffic-consumers',
            topics: ['traffic-detections'],
            autoOffsetReset: 'latest',
            enableAutoCommit: true,
            ...config
        };
        
        this.isConsuming = false;
        this.messageHandlers = new Map();
        this.statistics = {
            messagesConsumed: 0,
            bytesReceived: 0,
            errors: 0,
            startTime: Date.now()
        };
        
        console.log("📡 Mock Kafka Consumer başlatıldı");
    }

    // 🎯 Mesaj handler'ı kaydet
    on(event, handler) {
        this.messageHandlers.set(event, handler);
    }

    // 📥 Consuming başlat
    async subscribe(topics) {
        this.config.topics = Array.isArray(topics) ? topics : [topics];
        this.isConsuming = true;
        
        console.log(`📥 Kafka topics'e abone olundu: ${this.config.topics.join(', ')}`);
        
        // Mock mesaj akışını başlat
        this.startMockStream();
    }

    // 🎭 Mock mesaj akışı
    startMockStream() {
        const streamInterval = setInterval(() => {
            if (!this.isConsuming) {
                clearInterval(streamInterval);
                return;
            }
            
            // Random topic seç
            const topic = this.config.topics[Math.floor(Math.random() * this.config.topics.length)];
            
            // Mock mesaj oluştur
            const mockMessage = this.generateMockMessage(topic);
            
            // Mesajı işle
            this.processMessage(mockMessage);
            
        }, 100 + Math.random() * 200); // 100-300ms aralık
    }

    // 🎭 Mock mesaj oluştur
    generateMockMessage(topic) {
        const messageTypes = {
            'traffic-detections': this.generateTrafficDetectionMessage,
            'camera-status': this.generateCameraStatusMessage,
            'system-alerts': this.generateSystemAlertMessage
        };
        
        const generator = messageTypes[topic] || this.generateTrafficDetectionMessage;
        
        return {
            topic: topic,
            partition: Math.floor(Math.random() * 3),
            offset: this.statistics.messagesConsumed,
            key: `camera_${Math.floor(Math.random() * 5) + 1}`,
            value: generator.call(this),
            timestamp: Date.now(),
            headers: {
                'message-type': topic,
                'schema-version': '1.0'
            }
        };
    }

    // 🚗 Trafik tespit mesajı
    generateTrafficDetectionMessage() {
        const cameraIds = ['kadikoy', 'mecidiyekoy', 'fsm', 'besiktas', 'atasehir'];
        const cameraId = cameraIds[Math.floor(Math.random() * cameraIds.length)];
        
        const detections = [];
        const numDetections = Math.floor(Math.random() * 8) + 1;
        
        for (let i = 0; i < numDetections; i++) {
            detections.push({
                detection_id: `det_${Date.now()}_${i}`,
                class: ['car', 'truck', 'bus', 'motorcycle'][Math.floor(Math.random() * 4)],
                confidence: 0.6 + Math.random() * 0.4,
                bbox: {
                    x1: Math.floor(Math.random() * 600),
                    y1: Math.floor(Math.random() * 300 + 100),
                    x2: Math.floor(Math.random() * 100 + 700),
                    y2: Math.floor(Math.random() * 100 + 400)
                },
                risk_score: Math.random(),
                speed_kmh: Math.floor(Math.random() * 80 + 20),
                direction: Math.floor(Math.random() * 360),
                track_id: `track_${Math.random().toString(36).substr(2, 8)}`
            });
        }
        
        return {
            message_type: 'detection_result',
            timestamp: Date.now(),
            camera_id: cameraId,
            frame_id: `frame_${Date.now()}`,
            detections: detections,
            metadata: {
                model_version: 'YOLOv8n',
                inference_time_ms: 15 + Math.random() * 10,
                frame_resolution: '800x450',
                fps: 30
            },
            statistics: {
                total_detections: detections.length,
                high_risk_count: detections.filter(d => d.risk_score > 0.7).length,
                average_confidence: detections.length > 0 
                    ? (detections.reduce((sum, d) => sum + d.confidence, 0) / detections.length).toFixed(3)
                    : 0
            }
        };
    }

    // 📹 Kamera durum mesajı
    generateCameraStatusMessage() {
        const cameraIds = ['kadikoy', 'mecidiyekoy', 'fsm', 'besiktas', 'atasehir'];
        const statuses = ['online', 'offline', 'maintenance', 'error'];
        
        return {
            message_type: 'camera_status',
            timestamp: Date.now(),
            camera_id: cameraIds[Math.floor(Math.random() * cameraIds.length)],
            status: statuses[Math.floor(Math.random() * statuses.length)],
            health_score: Math.random(),
            stream_quality: {
                resolution: '800x450',
                fps: 28 + Math.floor(Math.random() * 5),
                bitrate_kbps: 1500 + Math.floor(Math.random() * 500),
                latency_ms: 40 + Math.floor(Math.random() * 30)
            },
            last_detection: Date.now() - Math.floor(Math.random() * 10000)
        };
    }

    // 🚨 Sistem alarm mesajı
    generateSystemAlertMessage() {
        const alertTypes = ['high_risk_detected', 'camera_offline', 'processing_error', 'traffic_jam'];
        const severities = ['low', 'medium', 'high', 'critical'];
        
        return {
            message_type: 'system_alert',
            timestamp: Date.now(),
            alert_id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            alert_type: alertTypes[Math.floor(Math.random() * alertTypes.length)],
            severity: severities[Math.floor(Math.random() * severities.length)],
            camera_id: `camera_${Math.floor(Math.random() * 5) + 1}`,
            description: "Mock alert açıklaması",
            resolved: Math.random() > 0.7,
            metadata: {
                risk_score: Math.random(),
                affected_area: `area_${Math.floor(Math.random() * 10) + 1}`,
                estimated_duration: Math.floor(Math.random() * 600) + 60 // 1-10 dakika
            }
        };
    }

    // 🔄 Mesaj işleme
    processMessage(message) {
        try {
            // İstatistikleri güncelle
            this.statistics.messagesConsumed++;
            this.statistics.bytesReceived += JSON.stringify(message).length;
            
            // Handler'ı çağır
            const handler = this.messageHandlers.get('message');
            if (handler) {
                handler(message);
            }
            
            // Auto-commit simülasyonu
            if (this.config.enableAutoCommit && Math.random() < 0.1) {
                this.commitOffset(message);
            }
            
        } catch (error) {
            this.statistics.errors++;
            console.error("❌ Mesaj işleme hatası:", error);
            
            const errorHandler = this.messageHandlers.get('error');
            if (errorHandler) {
                errorHandler(error);
            }
        }
    }

    // ✅ Offset commit simülasyonu
    commitOffset(message) {
        console.log(`✅ Offset commit: ${message.topic}:${message.partition}:${message.offset}`);
    }

    // 🛑 Consuming durdur
    async disconnect() {
        this.isConsuming = false;
        console.log("🛑 Kafka consumer bağlantısı kesildi");
    }

    // 📊 Consumer istatistikleri
    getStatistics() {
        const uptime = Date.now() - this.statistics.startTime;
        const throughput = this.statistics.messagesConsumed / (uptime / 1000);
        
        return {
            ...this.statistics,
            uptime: uptime,
            throughputPerSecond: throughput.toFixed(2),
            averageMessageSize: this.statistics.messagesConsumed > 0 
                ? Math.round(this.statistics.bytesReceived / this.statistics.messagesConsumed)
                : 0,
            errorRate: (this.statistics.errors / this.statistics.messagesConsumed * 100).toFixed(2) + '%',
            topics: this.config.topics,
            groupId: this.config.groupId
        };
    }
}

// 🌐 WebSocket Kafka Bridge (gerçek WebSocket entegrasyonu için)
class KafkaWebSocketBridge {
    constructor(wsUrl = 'ws://localhost:8080/kafka-stream') {
        this.wsUrl = wsUrl;
        this.ws = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.messageHandlers = new Map();
        
        console.log("🌐 Kafka WebSocket Bridge oluşturuldu");
    }

    // 🔌 WebSocket bağlantısı
    async connect() {
        try {
            this.ws = new WebSocket(this.wsUrl);
            
            this.ws.onopen = () => {
                this.isConnected = true;
                this.reconnectAttempts = 0;
                console.log("✅ Kafka WebSocket bağlantısı açıldı");
                
                // Heartbeat başlat
                this.startHeartbeat();
            };
            
            this.ws.onmessage = (event) => {
                this.handleMessage(event.data);
            };
            
            this.ws.onerror = (error) => {
                console.error("❌ WebSocket hatası:", error);
                const errorHandler = this.messageHandlers.get('error');
                if (errorHandler) errorHandler(error);
            };
            
            this.ws.onclose = () => {
                this.isConnected = false;
                console.log("🔌 WebSocket bağlantısı kapandı");
                this.attemptReconnect();
            };
            
        } catch (error) {
            console.error("❌ WebSocket bağlantı hatası:", error);
            this.attemptReconnect();
        }
    }

    // 🔄 Yeniden bağlanma
    attemptReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            console.error("❌ Maksimum yeniden bağlanma denemesi aşıldı");
            return;
        }
        
        this.reconnectAttempts++;
        const delay = Math.pow(2, this.reconnectAttempts) * 1000; // Exponential backoff
        
        console.log(`🔄 ${delay}ms sonra yeniden bağlanılacak (Deneme: ${this.reconnectAttempts})`);
        
        setTimeout(() => {
            if (!this.isConnected) {
                this.connect();
            }
        }, delay);
    }

    // 💓 Heartbeat
    startHeartbeat() {
        setInterval(() => {
            if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify({
                    type: 'heartbeat',
                    timestamp: Date.now()
                }));
            }
        }, 30000); // 30 saniye
    }

    // 📨 Mesaj işleme
    handleMessage(data) {
        try {
            const message = JSON.parse(data);
            
            const handler = this.messageHandlers.get(message.type || 'message');
            if (handler) {
                handler(message);
            }
            
        } catch (error) {
            console.error("❌ WebSocket mesaj parse hatası:", error);
        }
    }

    // 🎯 Event handler kaydet
    on(event, handler) {
        this.messageHandlers.set(event, handler);
    }

    // 📤 Mesaj gönder
    send(message) {
        if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(message));
        } else {
            console.warn("⚠️ WebSocket bağlantısı yok, mesaj gönderilemedi");
        }
    }

    // 🛑 Bağlantıyı kapat
    disconnect() {
        if (this.ws) {
            this.ws.close();
        }
    }
}

// 🏭 Factory fonksiyonları
const KafkaFactory = {
    createProducer: (config) => new MockKafkaProducer(config),
    createConsumer: (config) => new MockKafkaConsumer(config),
    createWebSocketBridge: (wsUrl) => new KafkaWebSocketBridge(wsUrl)
};

// Global export
if (typeof window !== 'undefined') {
    window.MockKafkaProducer = MockKafkaProducer;
    window.MockKafkaConsumer = MockKafkaConsumer;
    window.KafkaWebSocketBridge = KafkaWebSocketBridge;
    window.KafkaFactory = KafkaFactory;
}

console.log("📡 Mock Kafka Stream modülü yüklendi");