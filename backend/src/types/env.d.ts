declare namespace NodeJS {
  interface ProcessEnv {
    PORT?: string;
    MONGO_URI?: string;
    JWT_SECRET?: string;
    JWT_EXPIRES_IN?: string;
    SHIPPING_FEE_PER_SELLER?: string;
    FREE_SHIPPING_THRESHOLD?: string;
    CLOUDINARY_CLOUD_NAME?: string;
    CLOUDINARY_API_KEY?: string;
    CLOUDINARY_API_SECRET?: string;
    SAFEPAY_ENVIRONMENT?: string;
    SAFEPAY_API_KEY?: string;
    SAFEPAY_SECRET_KEY?: string;
    SAFEPAY_WEBHOOK_SECRET?: string;
    SAFEPAY_CURRENCY?: string;
    CLIENT_URL?: string;
  }
}
