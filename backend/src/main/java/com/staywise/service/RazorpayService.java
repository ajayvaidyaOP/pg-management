package com.staywise.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.staywise.domain.SubscriptionInvoice;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.*;

@Service
public class RazorpayService {
 private final ObjectMapper json; private final String key; private final String secret; private final String webhookSecret; private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
 public RazorpayService(ObjectMapper json,@Value("${app.razorpay.key-id:}") String key,@Value("${app.razorpay.key-secret:}") String secret,@Value("${app.razorpay.webhook-secret:}") String webhookSecret){this.json=json;this.key=key;this.secret=secret;this.webhookSecret=webhookSecret;}
 public boolean enabled(){return key!=null&&!key.isBlank()&&secret!=null&&!secret.isBlank();}
 public String key(){return key;}
 public String createOrder(SubscriptionInvoice invoice){if(!enabled())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Online billing is not configured.");try{Map<String,Object> data=new LinkedHashMap<>();data.put("amount",paise(invoice.getAmount()));data.put("currency","INR");data.put("receipt","SW-"+invoice.getId()+"-"+UUID.randomUUID().toString().substring(0,8));data.put("notes",Map.of("businessId",String.valueOf(invoice.getBusinessId()),"plan",invoice.getPlan()));JsonNode result=call("POST","/orders",json.writeValueAsString(data));String id=result.path("id").asText();if(id.isBlank())throw new IllegalStateException("Provider did not return an order ID");return id;}catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Payment provider could not create an order.");}}
 public void verifyCheckout(String order,String payment,String signature,SubscriptionInvoice invoice){if(!enabled())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Online billing is not configured.");if(!Objects.equals(order,invoice.getProviderOrderId())||!valid(secret,order+"|"+payment,signature))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid payment signature.");verifyCaptured(payment,order,invoice);}
 public void verifyCaptured(String payment,String order,SubscriptionInvoice invoice){try{JsonNode p=call("GET","/payments/"+payment,null);if(!p.path("order_id").asText().equals(order)||!p.path("status").asText().equals("captured")||!p.path("currency").asText().equals("INR")||p.path("amount").asLong()!=paise(invoice.getAmount()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Payment is not captured for this invoice.");}catch(ResponseStatusException e){throw e;}catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Could not verify the payment with the provider.");}}
 public JsonNode webhook(String body,String signature){if(webhookSecret==null||webhookSecret.isBlank())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Webhook is not configured.");if(!valid(webhookSecret,body,signature))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid webhook signature.");try{return json.readTree(body);}catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid webhook body.");}}
 public boolean valid(String secret,String message,String signature){if(signature==null||signature.isBlank())return false;try{Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));String expected=HexFormat.of().formatHex(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),signature.getBytes(StandardCharsets.UTF_8));}catch(Exception e){return false;}}
 private JsonNode call(String method,String path,String body)throws Exception{HttpRequest.Builder b=HttpRequest.newBuilder(URI.create("https://api.razorpay.com/v1"+path)).timeout(Duration.ofSeconds(15)).header("Authorization","Basic "+Base64.getEncoder().encodeToString((key+":"+secret).getBytes(StandardCharsets.UTF_8))).header("Content-Type","application/json");if(body==null)b.GET();else b.method(method,HttpRequest.BodyPublishers.ofString(body));HttpResponse<String> res=client.send(b.build(),HttpResponse.BodyHandlers.ofString());if(res.statusCode()<200||res.statusCode()>=300)throw new IllegalStateException("Provider returned "+res.statusCode());return json.readTree(res.body());}
 private long paise(BigDecimal amount){return amount.multiply(BigDecimal.valueOf(100)).setScale(0,RoundingMode.HALF_UP).longValueExact();}
}
