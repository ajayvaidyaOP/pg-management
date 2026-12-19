package com.staywise.service;

import org.slf4j.Logger;import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {
 private static final Logger log=LoggerFactory.getLogger(EmailService.class);
 private final String provider; private final String from; private final String host; private final ObjectProvider<JavaMailSender> sender;
 public EmailService(@Value("${app.email-provider:log}") String provider,@Value("${app.email-from:no-reply@kirayabook.example}") String from,@Value("${spring.mail.host:}") String host,ObjectProvider<JavaMailSender> sender){this.provider=provider;this.from=from;this.host=host;this.sender=sender;}
 public boolean configured(){return "smtp".equalsIgnoreCase(provider)&&host!=null&&!host.isBlank()&&sender.getIfAvailable()!=null;}
 public boolean send(String to,String subject,String body){if(!configured()){log.info("Email provider is not configured; message not delivered: to={}, subject={}",to,subject);return false;}JavaMailSender mail=sender.getIfAvailable();if(mail==null){log.warn("SMTP provider configured but JavaMailSender is unavailable; message not delivered");return false;}try{SimpleMailMessage m=new SimpleMailMessage();m.setFrom(from);m.setTo(to);m.setSubject(subject);m.setText(body);mail.send(m);return true;}catch(Exception e){log.warn("SMTP provider did not accept message for {}",to);return false;}}
}
