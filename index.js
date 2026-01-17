import express from "express";
import bodyParser from "body-parser";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();


const app = express();

// For JSON bodies in create payment
app.use(bodyParser.json());

// Token API — already done
app.post("/auth/token", async (req, res) => {
  try {
    const { CLIENT_ID, CLIENT_VERSION, CLIENT_SECRET } = process.env;
    const payload = new URLSearchParams({
      client_id: CLIENT_ID,
      client_version: CLIENT_VERSION,
      client_secret: CLIENT_SECRET,
      grant_type: "client_credentials"
    }).toString();

    const response = await axios.post(
      "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token",
      payload,
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    return res.status(200).json({
      success: true,
      tokenData: response.data,
    });
  } catch (error) {
    console.error("Token API Error:", error.response?.data || error.message);
    return res.status(500).json({
      success: false,
      message: "PhonePe Token API failed",
      error: error.response?.data || error.message,
    });
  }
});

// 📌 Create Payment API
app.post("/payment/create", async (req, res) => {
  try {

    const { amount, merchantOrderId, redirectUrl } = req.body;

    if (!amount || !merchantOrderId || !redirectUrl) {
      return res.status(400).json({
        success: false,
        message: "amount, merchantOrderId & redirectUrl are required",
      });
    }

    const tokenResp = await axios.post(
      "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token",
      new URLSearchParams({
        client_id: process.env.CLIENT_ID,
        client_version: process.env.CLIENT_VERSION,
        client_secret: process.env.CLIENT_SECRET,
        grant_type: "client_credentials"
      }).toString(),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    const accessToken = tokenResp.data.access_token;
    if (!accessToken) {
      return res.status(500).json({
        success: false,
        message: "Unable to get access token"
      });
    }

    const paymentPayload = {
      merchantOrderId: merchantOrderId,
      amount: amount, // amount should be in paise (e.g., 1000 = ₹10)
      expireAfter: 420,
      paymentFlow: {
        type: "PG_CHECKOUT",
        message: "Payment for order " + merchantOrderId,
        merchantUrls: {
          redirectUrl: redirectUrl,
        }
      }
    };

    const paymentResponse = await axios.post(
      "https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/pay",
      paymentPayload,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `O-Bearer ${accessToken}`,
        },
      }
    );

    return res.status(200).json({
      success: true,
      payment: paymentResponse.data,
    });
  } catch (error) {
    console.error(
      "Create Payment Error:",
      error.response?.data || error.message
    );

    return res.status(500).json({
      success: false,
      message: "Payment creation failed",
      error: error.response?.data || error.message,
    });
  }
});

app.get("/payment/status/:merchantOrderId", async (req, res) => {
  try {
    const { merchantOrderId } = req.params;

    if (!merchantOrderId) {
      return res.status(400).json({
        success: false,
        message: "merchantOrderId is required",
      });
    }

    // 1️⃣ Get OAuth Token
    const tokenResponse = await axios.post(
      "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token",
      new URLSearchParams({
        client_id: process.env.CLIENT_ID,
        client_version: process.env.CLIENT_VERSION,
        client_secret: process.env.CLIENT_SECRET,
        grant_type: "client_credentials",
      }).toString(),
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );

    const accessToken = tokenResponse.data.access_token;

    if (!accessToken) {
      return res.status(500).json({
        success: false,
        message: "Failed to generate access token",
      });
    }

    // 2️⃣ Call Order Status API
    const statusResponse = await axios.get(
      `https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/order/${merchantOrderId}/status`,
      {
        headers: {
          Authorization: `O-Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    return res.status(200).json({
      success: true,
      data: statusResponse.data,
    });
  } catch (error) {
    console.error(
      "Order Status API Error:",
      error.response?.data || error.message
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch order status",
      error: error.response?.data || error.message,
    });
  }
});


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server up on port ${PORT}`);
});